const fs=require('node:fs')
let failed=false,total=0
for(const name of ['bulk','quality','screens','use','recovery','privacy','bridge',...process.argv.includes('--patch')?['regression']:[]]){
 const rows=fs.readFileSync('results/'+name+'.jsonl','utf8').trim().split('\n').map(s=>JSON.parse(s))
 const checks=rows.filter(r=>r.name),errors=checks.filter(r=>r.ok!==true)
 total+=checks.length
 const expected={bulk:16,quality:10,screens:30,use:10,recovery:17,privacy:3,bridge:2,regression:3}[name]
 const faults=rows.filter(r=>r.aborted||r.crash||r.faults?.length||r.external?.length)
 console.log(name,checks.length-errors.length,'of',checks.length,'passed',errors.map(r=>r.name))
 if(faults.length||checks.length!==expected||errors.length){failed=true;if(faults.length)console.log(faults);if(checks.length!==expected)console.log('Expected',expected,'rows')}
}
console.log('Total checks',total)
if(failed)process.exitCode=1
