import { GraphQLError, getOperationAST, validate } from "graphql";
import { createHandler } from "graphql-http/lib/use/express";
import { describeGraphqlOperation, requiresGraphqlAdmin } from "./operation";
import { parseGraphqlDocument, compileGraphqlOperation, createGraphqlExecutionBudget, installGraphqlListBudgets } from "./limits";

const reject = (status, message) => [JSON.stringify({ errors: [{ message }] }), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", ...(status === 429 ? { "Retry-After": "60" } : {}) }
}];

export function createTaistoGraphqlHandler({ schema, isAuthenticationRequired, requestIdentity, requestApiKey = () => undefined }) {
  installGraphqlListBudgets(schema);
  return createHandler({
    async onSubscribe({ raw: req }, { query, operationName, variables }) {
      let document;
      let operation;
      let plan;
      try {
        document = parseGraphqlDocument(query);
        operation = getOperationAST(document, operationName);
        if (!operation) return [new GraphQLError("Unable to detect operation AST")];
        plan = compileGraphqlOperation(schema, document, operation);
      } catch (error) {
        return [error instanceof GraphQLError ? error : new GraphQLError("Invalid GraphQL document")];
      }

      const errors = validate(schema, document);
      if (errors.length) return errors;

      if (operation.operation === "mutation") req.graphqlOperation = describeGraphqlOperation(document, operation);
      const adminOperation = req.method !== "GET" && requiresGraphqlAdmin(req.graphqlOperation);
      if (adminOperation && requestApiKey(req) !== undefined) return reject(403, "API keys cannot administer Taisto");
      if (adminOperation && isAuthenticationRequired()) {
        let identity;
        try {
          identity = await requestIdentity(req);
        } catch (error) {
          if (error.status === 429) return reject(429, "Too many authentication attempts. Please try again later.");
          throw error;
        }
        if (!identity) return reject(401, "Authentication is required");
        req.auditActor = { type: "user", id: String(identity.id || ""), name: identity.username };
        if (identity.role !== "admin") return reject(403, "Admin access is required");
      }

      return { schema, document, operationName, variableValues: variables, contextValue: createGraphqlExecutionBudget(plan) };
    },
    onOperation({ raw: req }, _, result) {
      if (!req.graphqlOperation) return;
      // HTTP 200 also represents errors, skipped selections, and false from
      // public operator mutations. Check only real mutation response fields.
      req.auditGraphqlFailed = !req.graphqlOperation.responseKeys.some(key => {
        const value = result.data?.[key];
        return value != null && value !== false;
      });
    }
  });
}
