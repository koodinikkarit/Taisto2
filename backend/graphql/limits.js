import {
  GraphQLError, SchemaMetaFieldDef, TypeMetaFieldDef, defaultFieldResolver, getNamedType,
  isCompositeType, isInterfaceType, isListType, isNonNullType, isObjectType, parse
} from "graphql";

const MAX_SOURCE_LENGTH = 65536;
const MAX_TOKENS = 3000;
const MAX_DEPTH = 12;
const MAX_LIST_DEPTH = 3;
const MAX_SELECTIONS = 512;
const MAX_MUTATION_FIELDS = 12;
const MAX_COST = 25000;
const ASSUMED_LIST_LENGTH = 16;
const MAX_LIST_ITEMS = 8192;
const MAX_LIST_FIELD_RESULTS = 40000;
const listBudget = Symbol("GraphQL list budget");

const limitError = reason => new GraphQLError(`GraphQL operation exceeds the ${reason} limit`, {
  extensions: { code: "OPERATION_LIMIT_EXCEEDED" }
});

export function parseGraphqlDocument(source) {
  if (source.length > MAX_SOURCE_LENGTH) throw limitError("request size");
  return parse(source, { maxTokens: MAX_TOKENS });
}

function fieldType(schema, parent, field) {
  if (parent === schema.getQueryType()) {
    if (field === "__schema") return SchemaMetaFieldDef.type;
    if (field === "__type") return TypeMetaFieldDef.type;
  }
  return isObjectType(parent) || isInterfaceType(parent) ? parent.getFields()[field]?.type : undefined;
}

function listLayers(type) {
  let count = 0;
  while (isNonNullType(type) || isListType(type)) {
    if (isListType(type)) count++;
    type = type.ofType;
  }
  return count;
}

// Bound traversal before standard validation (which also walks fragments), and
// bound the amount of work before any application resolver can run. Selections
// are counted per spread, even when directives could skip them or GraphQL
// could merge identical fields. User-controlled aliases never affect the type.
export function compileGraphqlOperation(schema, document, operation) {
  const fragments = new Map(document.definitions.filter(node => node.kind === "FragmentDefinition")
    .map(node => [node.name.value, node]));
  const active = new Set();
  const listItemCosts = new WeakMap();
  let cost = 0;
  let selections = 0;
  let mutations = 0;
  const walk = (selectionSet, parent, depth, listDepth, multiplier) => {
    let fieldsPerItem = 0;
    for (const node of selectionSet.selections) {
      if (++selections > MAX_SELECTIONS) throw limitError("expanded selection count");
      if (node.kind === "Field") {
        fieldsPerItem++;
        if (depth > MAX_DEPTH) throw limitError("depth");
        if (operation.operation === "mutation" && depth === 1 && ++mutations > MAX_MUTATION_FIELDS) {
          throw limitError("mutation field count");
        }
        const type = fieldType(schema, parent, node.name.value);
        const lists = listLayers(type);
        if (listDepth + lists > MAX_LIST_DEPTH) throw limitError("nested list depth");
        const fieldWeight = multiplier * ASSUMED_LIST_LENGTH ** lists;
        cost += fieldWeight;
        if (cost > MAX_COST) throw limitError("complexity");
        const children = node.selectionSet ? walk(node.selectionSet, type && getNamedType(type), depth + 1, listDepth + lists, fieldWeight) : 0;
        if (lists) listItemCosts.set(node, Math.max(1, children));
        else fieldsPerItem += children;
      } else if (node.kind === "InlineFragment") {
        const condition = node.typeCondition && schema.getType(node.typeCondition.name.value);
        fieldsPerItem += walk(node.selectionSet, isCompositeType(condition) ? condition : parent, depth, listDepth, multiplier);
      } else if (node.kind === "FragmentSpread") {
        const name = node.name.value;
        const fragment = fragments.get(name);
        // Let the standard rules report missing or cyclic fragments.
        if (!fragment || active.has(name)) continue;
        const condition = schema.getType(fragment.typeCondition.name.value);
        active.add(name);
        fieldsPerItem += walk(fragment.selectionSet, isCompositeType(condition) ? condition : parent, depth, listDepth, multiplier);
        active.delete(name);
      }
    }
    return fieldsPerItem;
  };

  const root = schema.getRootType(operation.operation);
  walk(operation.selectionSet, root, 1, 0, 1);
  return { cost, listItemCosts };
}

export function createGraphqlExecutionBudget({ listItemCosts }) {
  return { [listBudget]: { remainingItems: MAX_LIST_ITEMS, remainingFields: MAX_LIST_FIELD_RESULTS, listItemCosts } };
}

// The preflight cost assumes typical cardinalities, not the current database.
// Apply a hard aggregate bound to actual rows before GraphQL expands them. All
// application list resolvers return arrays; other callers (fixed internal REST
// queries) do not carry a public request budget and are unchanged.
export function installGraphqlListBudgets(schema) {
  for (const type of Object.values(schema.getTypeMap())) {
    if (!isObjectType(type) || type.name.startsWith("__")) continue;
    for (const field of Object.values(type.getFields())) {
      const layers = listLayers(field.type);
      if (!layers) continue;
      const resolve = field.resolve || defaultFieldResolver;
      field.resolve = function (source, args, context, info) {
        const budget = context?.[listBudget];
        if (!budget) return resolve.call(this, source, args, context, info);
        if (budget.remainingItems <= 0 || budget.remainingFields <= 0) throw limitError("returned list work");
        // A list item may perform many non-list selections before reaching a
        // further budget check. Charge those here, including merged selections.
        const fieldsPerItem = info.fieldNodes.reduce((sum, node) => sum + (budget.listItemCosts.get(node) ?? 1), 0);
        const charge = (value, remainingLayers) => {
          if (value == null) return value;
          const count = Array.isArray(value) ? value.length : Infinity;
          const fields = count * (remainingLayers > 1 ? 1 : fieldsPerItem);
          if (count > budget.remainingItems || fields > budget.remainingFields) {
            budget.remainingItems = 0;
            throw limitError("returned list work");
          }
          budget.remainingItems -= count;
          budget.remainingFields -= fields;
          if (remainingLayers > 1) value.forEach(item => charge(item, remainingLayers - 1));
          return value;
        };
        const value = resolve.call(this, source, args, context, info);
        return value && typeof value.then === "function" ? value.then(result => charge(result, layers)) : charge(value, layers);
      };
    }
  }
}
