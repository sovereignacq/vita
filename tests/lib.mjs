// Tiny assertion helper shared by the node tests: prints PASS/FAIL per check and exits 1 if anything failed.
let pass = 0, fail = 0; const fails = [];
export function section(name) { console.log(`\n# ${name}`); }
export function check(name, ok, info = '') { if (ok) { pass++; console.log(`  PASS ${name}${info !== '' ? '  (' + info + ')' : ''}`); } else { fail++; fails.push(name); console.log(`  FAIL ${name}${info !== '' ? '  (' + info + ')' : ''}`); } return ok; }
export function done() { console.log(`\n${pass} passed, ${fail} failed${fail ? ': ' + fails.join('; ') : ''}`); process.exit(fail ? 1 : 0); }
