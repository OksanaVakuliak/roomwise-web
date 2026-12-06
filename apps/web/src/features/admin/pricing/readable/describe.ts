import {
  FORMULA_VARIABLES,
  type FormulaNode,
  parse,
} from '@roomwise/calc-engine';

export type ComparisonOperator = '==' | '!=' | '<' | '>' | '<=' | '>=';

export type ReadableNode =
  | { kind: 'sum'; parts: { sign: '+' | '-'; node: ReadableNode }[] }
  | { kind: 'product'; factors: ReadableNode[] }
  | { kind: 'division'; left: ReadableNode; right: ReadableNode }
  | { kind: 'negate'; node: ReadableNode }
  | { kind: 'group'; node: ReadableNode }
  | { kind: 'variable'; name: string }
  | { kind: 'flag'; name: string; value: boolean }
  | { kind: 'coefficient'; key: string }
  | { kind: 'number'; value: number }
  | { kind: 'boolean'; value: boolean }
  | { kind: 'text'; value: string }
  | { kind: 'enum'; variable: string; value: string }
  | {
      kind: 'comparison';
      operator: ComparisonOperator;
      left: ReadableNode;
      right: ReadableNode;
    }
  | { kind: 'logical'; operator: 'and' | 'or'; operands: ReadableNode[] }
  | { kind: 'not'; node: ReadableNode }
  | {
      kind: 'condition';
      branches: { test: ReadableNode; then: ReadableNode }[];
      otherwise: ReadableNode;
    }
  | { kind: 'call'; name: string; args: ReadableNode[] };

type Binary = Extract<FormulaNode, { type: 'Binary' }>;

const BINARY_PRECEDENCE = {
  '||': 1,
  '&&': 2,
  '==': 3,
  '!=': 3,
  '<': 4,
  '>': 4,
  '<=': 4,
  '>=': 4,
  '+': 5,
  '-': 5,
  '*': 6,
  '/': 6,
} as const;

const UNARY_PRECEDENCE = 7;
const ATOM_PRECEDENCE = 8;

const VARIABLES = new Map(
  Object.values(FORMULA_VARIABLES)
    .flat()
    .map((variable) => [variable.name, variable]),
);

const variableKind = (node: FormulaNode) =>
  node.type === 'Identifier' ? VARIABLES.get(node.name)?.kind : undefined;

function precedence(node: FormulaNode): number {
  switch (node.type) {
    case 'Conditional':
      return 0;
    case 'Binary':
      return BINARY_PRECEDENCE[node.operator];
    case 'Unary':
      return UNARY_PRECEDENCE;
    default:
      return ATOM_PRECEDENCE;
  }
}

function operand(node: FormulaNode, minimum: number): ReadableNode {
  const built = build(node);
  return precedence(node) < minimum ? { kind: 'group', node: built } : built;
}

function truthy(node: FormulaNode, minimum: number): ReadableNode {
  if (node.type === 'Identifier' && variableKind(node) === 'boolean') {
    return { kind: 'flag', name: node.name, value: true };
  }
  return operand(node, minimum);
}

function chain(node: FormulaNode, operators: readonly string[]) {
  const rest: Binary[] = [];
  let current = node;
  while (current.type === 'Binary' && operators.includes(current.operator)) {
    rest.unshift(current);
    current = current.left;
  }
  return { first: current, rest };
}

function buildSum(node: Binary): ReadableNode {
  const { first, rest } = chain(node, ['+', '-']);
  return {
    kind: 'sum',
    parts: [
      { sign: '+', node: operand(first, 5) },
      ...rest.map((term) => ({
        sign: term.operator as '+' | '-',
        node: operand(term.right, 6),
      })),
    ],
  };
}

function buildProduct(node: Binary): ReadableNode {
  const { first, rest } = chain(node, ['*']);
  return {
    kind: 'product',
    factors: [
      operand(first, 6),
      ...rest.map((factor) => operand(factor.right, 7)),
    ],
  };
}

function buildLogical(node: Binary): ReadableNode {
  const { first, rest } = chain(node, [node.operator]);
  const minimum = BINARY_PRECEDENCE[node.operator] + 1;
  return {
    kind: 'logical',
    operator: node.operator === '&&' ? 'and' : 'or',
    operands: [
      truthy(first, minimum),
      ...rest.map((item) => truthy(item.right, minimum)),
    ],
  };
}

function enumOf(
  variable: FormulaNode,
  other: FormulaNode,
): ReadableNode | null {
  if (
    variable.type === 'Identifier' &&
    variableKind(variable) === 'enum' &&
    other.type === 'Literal' &&
    typeof other.value === 'string'
  ) {
    return { kind: 'enum', variable: variable.name, value: other.value };
  }
  return null;
}

function buildComparison(node: Binary): ReadableNode {
  const minimum = BINARY_PRECEDENCE[node.operator] + 1;
  return {
    kind: 'comparison',
    operator: node.operator as ComparisonOperator,
    left: enumOf(node.right, node.left) ?? operand(node.left, minimum),
    right: enumOf(node.left, node.right) ?? operand(node.right, minimum),
  };
}

function buildBinary(node: Binary): ReadableNode {
  switch (node.operator) {
    case '+':
    case '-':
      return buildSum(node);
    case '*':
      return buildProduct(node);
    case '/':
      return {
        kind: 'division',
        left: operand(node.left, 6),
        right: operand(node.right, 7),
      };
    case '&&':
    case '||':
      return buildLogical(node);
    default:
      return buildComparison(node);
  }
}

function buildConditional(
  node: Extract<FormulaNode, { type: 'Conditional' }>,
): ReadableNode {
  const branches: { test: ReadableNode; then: ReadableNode }[] = [];
  let current: FormulaNode = node;
  while (current.type === 'Conditional') {
    branches.push({
      test: truthy(current.test, 0),
      then: build(current.consequent),
    });
    current = current.alternate;
  }
  return { kind: 'condition', branches, otherwise: build(current) };
}

function build(node: FormulaNode): ReadableNode {
  switch (node.type) {
    case 'Literal':
      if (typeof node.value === 'number') {
        return { kind: 'number', value: node.value };
      }
      return typeof node.value === 'boolean'
        ? { kind: 'boolean', value: node.value }
        : { kind: 'text', value: node.value };
    case 'Identifier':
      return { kind: 'variable', name: node.name };
    case 'Member':
      return node.object.type === 'Identifier' && node.object.name === 'coef'
        ? { kind: 'coefficient', key: node.property.name }
        : { kind: 'variable', name: node.property.name };
    case 'Call':
      return {
        kind: 'call',
        name: node.callee.type === 'Identifier' ? node.callee.name : '',
        args: node.args.map(build),
      };
    case 'Unary':
      if (node.operator === '-') {
        return { kind: 'negate', node: operand(node.argument, 7) };
      }
      if (
        node.argument.type === 'Identifier' &&
        variableKind(node.argument) === 'boolean'
      ) {
        return { kind: 'flag', name: node.argument.name, value: false };
      }
      return { kind: 'not', node: operand(node.argument, 7) };
    case 'Binary':
      return buildBinary(node);
    case 'Conditional':
      return buildConditional(node);
  }
}

export function describeFormula(source: string): ReadableNode | null {
  const result = parse(source);
  return result.ok ? build(result.ast) : null;
}
