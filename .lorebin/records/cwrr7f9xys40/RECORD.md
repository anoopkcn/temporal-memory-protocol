# Support edit --link in the Lorebin relationship check

- TYPE: task
- STATUS: CLOSED
- CREATED: 2026-12-26T10:22:31.286Z
- UPDATED: 2026-12-26T10:22:50.257Z
- ORIGIN: p-v7kbfb0561rgjj0a/mbgrtcfyk8bm
- SENDER: lorebin
- SUGGESTION: s-69vk1eqe9xgz
- ACTION: {"id":"cwrr7f9xys40","action":"create","statement":"bf441c916bedce481c721f1f72dfa57f992a1b26ddae9b26883f554cc71e5dcb","created":{"at":"2026-12-26T10:22:31.286Z","actor":"akc"},"source":{"project_id":"p-v7kbfb0561rgjj0a","name":"lorebin","record_id":"mbgrtcfyk8bm"},"data":{"suggestion":"s-69vk1eqe9xgz"}}
- ACTION: {"id":"8n599vc2tp0k","action":"edit","statement":"e8813c2dfbf7a17ea41cfd5cf703a87800db6e0b2c6c9f87c9db97bc4e8d0236","created":{"at":"2026-12-26T10:22:50.256Z","actor":"akc"},"data":{}}
- ACTION: {"id":"9dh7bpe5x5hv","action":"close","statement":"e8813c2dfbf7a17ea41cfd5cf703a87800db6e0b2c6c9f87c9db97bc4e8d0236","created":{"at":"2026-12-26T10:22:50.256Z","actor":"akc"},"data":{"claim":"c-ptgct9bcn74t","result":"completed"}}

The next Lorebin release removes `lorebin link` and replaces it with `lorebin edit SOURCE --link TARGET`. The relationship test in `implementations/check-lorebin.cjs` still calls `link`, so it fails against that version.

The change below uses `link` when the CLI has it and `edit --link` otherwise. The TMP workflow can keep building Lorebin 0.20.2, which has no `edit --link`, and Lorebin can then pin the new TMP commit.

All 10 tests passed on 2026-12-26 with TMP `1d78b6a` and `db25a22`, each against Lorebin 0.20.2 (`6049d42`) and Lorebin commit `192b796`, which is on an unreleased branch.

```diff
@@ -198,6 +198,7 @@
 
 test('Lorebin applies the relationship matrix and property restrictions', t => {
   const { run, read } = project(t)
+  const hasLink = read('help').commands.some(({ command }) => command === 'link')
   for (const [index, row] of examples.relationships.entries()) {
     const { from, to, properties = [], expect } = row
     const scope = ['--subject', 'pair.' + index]
@@ -206,7 +207,9 @@
     const target = run('add', 'Target ' + index, '--type', to, ...scope)
     const pin = properties.includes('revision') ? '@' + read('timeline', target).statement : ''
     const flags = properties.filter(property => property !== 'revision').map(property => '--' + property)
-    const preview = () => read('link', source, target + pin, ...flags, '--dry-run')
+    const preview = () => hasLink
+      ? read('link', source, target + pin, ...flags, '--dry-run')
+      : JSON.parse(run('edit', source, '--link', target + pin, ...flags.flatMap(flag => [flag, target + pin]), '--dry-run', '--json')).links[0]
     if (expect === null) {
       assert.throws(preview, error => error.status === 2 && JSON.parse(error.stderr).error.code === 'UsageError', JSON.stringify(row))
     } else {
```

Lorebin pins `db25a22`, the 0.1.0 draft. If it should stay on 0.1.0, apply the same change on a branch from that commit as well.

