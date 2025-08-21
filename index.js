const fs = require('fs');

function mergeStringEnumAnyOf(node) {
  if (!Array.isArray(node.anyOf)) return false;
  const allStringEnums = node.anyOf.every(
    s => s && typeof s === 'object' && s.type === 'string' && Array.isArray(s.enum)
  );
  if (!allStringEnums) return false;
  const enums = [];
  node.anyOf.forEach(s => s.enum.forEach(v => enums.push(v)));
  node.type = 'string';
  node.enum = Array.from(new Set(enums));
  delete node.anyOf;
  return true;
}

function mergeSingleVariant(node, keyword) {
  if (!Array.isArray(node[keyword])) return false;
  const arr = node[keyword];
  if (arr.length !== 1) return false;
  const only = arr[0];
  if (!only || typeof only !== 'object') return false;
  delete node[keyword];
  Object.assign(node, only);
  return true;
}

function removeNullFromEnum(node) {
  if (!Array.isArray(node.enum)) return;
  if (!node.enum.some(v => v === null)) return;
  node.enum = node.enum.filter(v => v !== null);
  node.nullable = true;
}

function fixTypeNull(node) {
  if (node.type === 'null') {
    node.type = 'object';
    node.nullable = true;
    if (node.properties == null) node.properties = {};
    if (node.additionalProperties == null) node.additionalProperties = false;
  }
  if (Array.isArray(node.type) && node.type.includes('null')) {
    const nonNull = node.type.filter(t => t !== 'null');
    node.nullable = true;
    if (nonNull.length === 1) node.type = nonNull[0];
    else if (nonNull.length === 0) node.type = 'object';
    else node.type = nonNull;
  }
}

function stripNullFromVariants(node, keyword) {
  if (!Array.isArray(node[keyword])) return;
  const withNull = node[keyword].some(s => s && s.type === 'null');
  if (!withNull) return;
  node[keyword] = node[keyword].filter(s => !(s && s.type === 'null'));
  node.nullable = true;
  if (node[keyword].length === 1) {
    const only = node[keyword][0];
    if (only && (only.type || only.$ref || only.allOf || only.anyOf || only.oneOf || only.properties || only.items)) {
      delete node[keyword];
      Object.assign(node, only);
    }
  }
}

function recurse(node) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    node.forEach(recurse);
    return;
  }
  for (const k of Object.keys(node)) recurse(node[k]);

  if (node.items && typeof node.items === 'object') {
    fixTypeNull(node.items);
    removeNullFromEnum(node.items);
    stripNullFromVariants(node.items, 'oneOf');
    stripNullFromVariants(node.items, 'anyOf');
  }

  fixTypeNull(node);
  removeNullFromEnum(node);
  stripNullFromVariants(node, 'oneOf');
  stripNullFromVariants(node, 'anyOf');
  mergeStringEnumAnyOf(node);
  mergeSingleVariant(node, 'anyOf');
  mergeSingleVariant(node, 'oneOf');
}

const [,, inFile, outFile] = process.argv;
if (!inFile || !outFile) {
  console.error('usage: node fix.js in.json out.json');
  process.exit(1);
}
const doc = JSON.parse(fs.readFileSync(inFile, 'utf8'));
if (doc.openapi && /^3\.1\./.test(doc.openapi)) doc.openapi = '3.0.3';
recurse(doc);
fs.writeFileSync(outFile, JSON.stringify(doc, null, 2));

