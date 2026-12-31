const {spawnSync}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path')
const cwd=fs.mkdtempSync(path.join(__dirname,'run-'))
console.log('Output directory',cwd)
function run(script,...args){
 const r=spawnSync(process.execPath,[path.join(__dirname,script),...args],{cwd,stdio:'inherit'})
 if(r.error)throw r.error
 if(r.status!==0)process.exit(r.status||1)
}
for(const suite of ['privacy','regression','screens','use','recovery','quality','bulk'])run('runner.cjs',suite)
run('bridge.cjs')
run('check.cjs','--patch')
