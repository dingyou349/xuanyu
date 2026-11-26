import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let t = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
t = t.replace('use serde_json::{Map, Value};', 'use serde_json::{json, Map, Value};');
writeFileSync(p, t, 'utf8');
console.log('[patch] import json');
