import assert from "assert";
import { EventEmitter } from "events";
import fs from "fs";
import os from "os";
import path from "path";
import express from "express";
import { parseSync } from "@babel/core";
import { execute, getOperationAST, graphql, GraphQLSchema, GraphQLObjectType, GraphQLList, GraphQLNonNull, GraphQLString, GraphQLBoolean } from "graphql";
import { getGraphqlOperation, requiresGraphqlAdmin } from "../backend/graphql/operation";
import { createTaistoGraphqlHandler } from "../backend/graphql/http";
import { parseGraphqlDocument, compileGraphqlOperation, createGraphqlExecutionBudget } from "../backend/graphql/limits";
import { auditHttpMutations } from "../backend/audit";
import { initializeDatabaseStorage, listAuditLogs, closeDatabaseStorage, subscribeAuditLog } from "../backend/storage/SqliteStorage";

const inspect = (query, operationName) => getGraphqlOperation(query, operationName);
const attack = 'mutation { ...Outer } fragment Outer on MutationType { ... on MutationType { ...Inner } } fragment Inner on MutationType { alias: removeMatrix }';
const allowed = 'mutation { ...F } fragment F on MutationType { executeConGroup }';
assert.strictEqual(requiresGraphqlAdmin(inspect(attack)), true);
assert.strictEqual(requiresGraphqlAdmin(inspect(allowed)), false);
assert.strictEqual(requiresGraphqlAdmin(inspect('mutation { executeConGroup ... on MutationType { removeMatrix } }')), true);
assert.strictEqual(requiresGraphqlAdmin(inspect('mutation { ...Missing }')), true);
assert.strictEqual(requiresGraphqlAdmin(inspect('mutation { ...F } fragment F on MutationType { ...F }')), true);
const multi = 'query View { ping } mutation Edit { removeMatrix } mutation Run { executeConGroup }';
assert.strictEqual(requiresGraphqlAdmin(inspect(multi, 'Edit')), true);
assert.strictEqual(requiresGraphqlAdmin(inspect(multi, 'Run')), false);
assert.strictEqual(inspect(multi), null);

let removed = false;
const schema = new GraphQLSchema({
  query: new GraphQLObjectType({ name: 'QueryType', fields: { ping: { type: GraphQLString } } }),
  mutation: new GraphQLObjectType({ name: 'MutationType', fields: {
    removeMatrix: { type: GraphQLBoolean, resolve: () => { removed = true; return true; } },
    executeConGroup: { type: GraphQLBoolean, resolve: () => true }
  } })
});

async function checkResourceLimits() {
  let reads = 0;
  let fixtureSize = 2;
  const Item = new GraphQLObjectType({ name: "FixtureItem", fields: () => ({
    label: { type: GraphQLString },
    details: { type: Item },
    items: { type: new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(Item))) }
  }) });
  const fixtureSchema = new GraphQLSchema({ query: new GraphQLObjectType({ name: "FixtureQuery", fields: {
    items: { type: new GraphQLList(Item), resolve: () => {
      reads++;
      return Array.from({ length: fixtureSize }, () => ({ label: "fixture" }));
    } }
  } }) });
  const inspectCost = (source, operationName) => {
    const document = parseGraphqlDocument(source);
    return compileGraphqlOperation(fixtureSchema, document, getOperationAST(document, operationName)).cost;
  };
  const cost = inspectCost("{ items { label } }");
  assert.strictEqual(inspectCost("{ items { ... on FixtureItem { label } } }"), cost);
  assert.strictEqual(inspectCost("{ items { ...Labels } } fragment Labels on FixtureItem { label }"), cost);
  assert.strictEqual(inspectCost("{ left: items { ...Labels } right: items { ...Labels } } fragment Labels on FixtureItem { label }"), cost * 2);
  assert.strictEqual(inspectCost("query First { items { label } } query Second { items { a: label b: label } }", "First"), cost);
  const listSelection = "items {".repeat(4) + "label" + "}".repeat(4);
  assert.throws(() => inspectCost(`{ ${listSelection} }`), /nested list depth/);
  const deepDetail = "details {".repeat(12) + "label" + "}".repeat(12);
  assert.throws(() => inspectCost(`{ items { ${deepDetail} } }`), /operation exceeds the depth/);
  const threeLists = "items {".repeat(3) + "a: label b: label c: label d: label e: label f: label" + "}".repeat(3);
  assert.throws(() => inspectCost(`{ ${threeLists} }`), /complexity/);
  assert.strictEqual(reads, 0, "query limits only inspect schema and document metadata");

  const app = express();
  app.use(express.json());
  app.all("/api", createTaistoGraphqlHandler({ schema: fixtureSchema, isAuthenticationRequired: () => false }));
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise(resolve => server.once("listening", resolve));
    const endpoint = `http://127.0.0.1:${server.address().port}/api`;
    const query = "{ items { label } }";
    for (const response of [
      await fetch(`${endpoint}?query=${encodeURIComponent(query)}`),
      await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query }) })
    ]) {
      assert.strictEqual(response.status, 200);
      assert.deepStrictEqual((await response.json()).data.items, [{ label: "fixture" }, { label: "fixture" }]);
    }
    const response = await fetch(endpoint, {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/graphql-response+json" },
      body: JSON.stringify({ query: " ".repeat(65536) + query })
    });
    assert.strictEqual(response.status, 400);
    assert.strictEqual((await response.json()).errors[0].extensions.code, "OPERATION_LIMIT_EXCEEDED");
    assert.strictEqual(reads, 2, "an oversized document does not reach a resolver");

    for (const [size, source] of [
      [8193, query],
      [8000, "{ items { a: label b: label c: label d: label e: label f: label } }"]
    ]) {
      fixtureSize = size;
      const document = parseGraphqlDocument(source);
      const result = await execute({ schema: fixtureSchema, document,
        contextValue: createGraphqlExecutionBudget(compileGraphqlOperation(fixtureSchema, document, getOperationAST(document))) });
      assert.strictEqual(result.data.items, null);
      assert.strictEqual(result.errors[0].extensions.code, "OPERATION_LIMIT_EXCEEDED");
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

async function checkFrontendDocuments(directory) {
  const oldPaths = [process.env.TAISTO_DATABASE_PATH, process.env.TAISTO_JSON_DATABASE_PATH];
  try {
    process.env.TAISTO_DATABASE_PATH = path.join(directory, "frontend-schema.sqlite");
    process.env.TAISTO_JSON_DATABASE_PATH = path.join(directory, "missing.json");
    const { default: frontendSchema } = await import("../backend/graphql/RootTypes");
    const frontendDirectory = path.resolve(__dirname, "../js");
    let checked = 0;
    const visit = (node, relativeFile) => {
      if (!node || typeof node !== "object") return;
      if (node.type === "TaggedTemplateExpression" && node.tag.name === "gql") {
        assert.strictEqual(node.quasi.expressions.length, 0, relativeFile);
        const document = parseGraphqlDocument(node.quasi.quasis[0].value.cooked);
        for (const operation of document.definitions.filter(node => node.kind === "OperationDefinition")) {
          assert.doesNotThrow(() => compileGraphqlOperation(frontendSchema, document, operation), relativeFile);
          checked++;
        }
      }
      for (const child of Object.values(node)) {
        if (Array.isArray(child)) child.forEach(item => visit(item, relativeFile));
        else visit(child, relativeFile);
      }
    };
    for (const file of fs.readdirSync(frontendDirectory, { recursive: true, withFileTypes: true })) {
      if (!file.isFile() || !/\.jsx?$/.test(file.name)) continue;
      const filename = path.join(file.parentPath, file.name);
      const source = fs.readFileSync(filename, "utf8");
      if (!source.includes("gql`")) continue;
      visit(parseSync(source, { filename, configFile: false, babelrc: false, parserOpts: { plugins: ["jsx"] } }), path.relative(frontendDirectory, filename));
    }
    assert.ok(checked > 50, "check the client’s GraphQL documents against the production limits");
    console.log(`GraphQL resource limits accepted all ${checked} frontend documents`);
  } finally {
    ["TAISTO_DATABASE_PATH", "TAISTO_JSON_DATABASE_PATH"].forEach((key, index) => {
      if (oldPaths[index] == null) delete process.env[key];
      else process.env[key] = oldPaths[index];
    });
    closeDatabaseStorage();
  }
}

async function checkAuditOutcomes(directory) {
  initializeDatabaseStorage({ sqlitePath: path.join(directory, "outcomes.sqlite") });
  const outcomes = [], forwarded = [];
  const unsubscribe = subscribeAuditLog(entry => forwarded.push(entry));
  let actionResult = false;
  const outcomeSchema = new GraphQLSchema({ query: schema.getQueryType(), mutation: new GraphQLObjectType({
    name: "MutationType", fields: { executeConGroup: { type: GraphQLBoolean, resolve: () => actionResult } }
  }) });
  const app = express();
  app.use(express.json());
  app.use(auditHttpMutations());
  app.use((req, res, next) => {
    res.once("finish", () => outcomes.push(req.auditGraphqlFailed));
    next();
  });
  app.all("/api", createTaistoGraphqlHandler({ schema: outcomeSchema, isAuthenticationRequired: () => false }));
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise(resolve => server.once("listening", resolve));
    const endpoint = `http://127.0.0.1:${server.address().port}/api`;
    const post = async query => {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query }) });
      assert.strictEqual(response.status, 200);
      return (await response.json()).data;
    };
    assert.deepStrictEqual(await post("mutation { info: __typename attempt: executeConGroup }"), { info: "MutationType", attempt: false });
    actionResult = null;
    assert.deepStrictEqual(await post("mutation { attempt: executeConGroup }"), { attempt: null });
    actionResult = true;
    assert.deepStrictEqual(await post("mutation { attempt: executeConGroup @skip(if: true) }"), {});
    assert.deepStrictEqual(await post("mutation { ...Apply } fragment Apply on MutationType { applied: executeConGroup }"), { applied: true });
    assert.deepStrictEqual(outcomes, [true, true, true, false]);
    const entries = listAuditLogs({ action: "graphql.executeConGroup" }).rows;
    assert.strictEqual(entries.filter(row => !row.success && row.details.sampledDenial).length, 1);
    assert.strictEqual(entries.filter(row => row.success).length, 1);
    assert.strictEqual(forwarded.length, 1);
  } finally {
    await new Promise(resolve => server.close(resolve));
    unsubscribe();
    closeDatabaseStorage();
  }
}

async function run() {
  // The malicious document is valid GraphQL and reaches the resolver without the guard.
  const result = await graphql({ schema, source: attack });
  assert.strictEqual(result.errors, undefined);
  assert.strictEqual(removed, true);
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'taisto-graphql-security-'));
  try {
    initializeDatabaseStorage({ sqlitePath: path.join(temporaryDirectory, 'taisto.sqlite') });
    const audit = auditHttpMutations();
    const log = (query, operationName, endpoint = '/api') => {
      const req = { method: 'POST', originalUrl: endpoint, path: endpoint, body: { query, operationName },
        graphqlOperation: inspect(query, operationName), ip: '127.0.0.1' };
      const res = new EventEmitter();
      res.statusCode = 200;
      audit(req, res, () => {});
      res.emit('finish');
    };
    log('# comment\nmutation { ...F } fragment F on MutationType { removeMatrix }');
    log(multi, 'Edit');
    log(multi, 'View');
    log(attack, undefined, '/api/');
    log(attack, undefined, '/API');
    log('mutation { executeConGroup removeMatrix }');
    const logs = listAuditLogs();
    assert.strictEqual(logs.total, 5);
    assert.strictEqual(logs.rows.filter(row => row.action === 'graphql.removeMatrix').length, 4);
    assert.ok(JSON.stringify(logs.rows).includes('executeConGroup'));
    assert.ok(JSON.stringify(logs.rows).includes('removeMatrix'));
    assert.ok(logs.rows.every(row => !JSON.stringify(row.details).includes('fragment F')));
    console.log('GraphQL authorization and audit tests passed');
    closeDatabaseStorage();
    await checkResourceLimits();
    await checkAuditOutcomes(temporaryDirectory);
    await checkFrontendDocuments(temporaryDirectory);
  } finally {
    closeDatabaseStorage();
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
