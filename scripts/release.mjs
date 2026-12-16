// Run from the repository root with GitHub CLI access to the intended repository.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const run=(bin,...args)=>execFileSync(bin,args,{encoding:'utf8'}).trim();
const git=(...args)=>run('git',...args);
const version=readFileSync('VERSION','utf8').trim();
if(!/^\d+\.\d+\.\d+$/.test(version))throw new Error('Invalid VERSION');
const tag='v'+version;
const ref=git('rev-parse','HEAD');
const repository=process.env.GITHUB_REPOSITORY||run('gh','repo','view','--json','nameWithOwner','--jq','.nameWithOwner');
if(!/^[a-z0-9._-]+\/[a-z0-9._-]+$/i.test(repository))throw new Error('Check the target repository');
if(git('status','--porcelain','--untracked-files=no'))throw new Error('Commit or set aside local changes first');
for(const check of [['build.mjs','--check'],['tests/check.mjs']]){
  execFileSync(process.execPath,check,{stdio:'inherit'});
}
const notes=readFileSync('CHANGELOG.md','utf8').split('## '+version+'\n')[1]?.split('\n## ')[0]?.trim();
if(!notes)throw new Error('Missing changelog entry');
const args=['release','create',tag,'index.html','--repo',repository,'--target',ref,
  '--title','ASCII Portrait Studio '+tag,'--notes','Download **index.html** and open the saved file in a browser. The editor runs offline.\n\n'+
  notes.replaceAll('](docs/','](https://github.com/'+repository+'/blob/'+tag+'/docs/')
       .replaceAll('](tests/','](https://github.com/'+repository+'/blob/'+tag+'/tests/')];
if(process.argv.includes('--publish')){
  const remote=run('gh','api','repos/'+repository+'/commits/main','--jq','.sha');
  if(remote!==ref)throw new Error('Only publish a checked main revision');
  execFileSync('gh',args,{stdio:'inherit'});
}else console.log('Validated '+repository+' '+tag+' at '+ref+'. No release created.');
