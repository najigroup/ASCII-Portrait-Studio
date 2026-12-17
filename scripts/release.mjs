// Run from the repository root with GitHub CLI access to the intended repository.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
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
const publish=process.argv.includes('--publish');
if(publish||process.argv.includes('--windows')){
  const dir=mkdtempSync(join(tmpdir(),'glyph-release-'));
  try{
    const setup=join(dir,'Glyph-Setup-x64.exe');
    execFileSync(process.execPath,['windows/build.mjs',setup],{stdio:'inherit'});
    const files=['index.html',setup], sums=join(dir,'SHA256SUMS.txt');
    writeFileSync(sums,files.map(file=>createHash('sha256').update(readFileSync(file)).digest('hex')+'  '+basename(file)+'\n').join(''));
    if(publish){
      const remote=run('gh','api','repos/'+repository+'/commits/main','--jq','.sha');
      if(remote!==ref)throw new Error('Only publish a checked main revision');
      const body='Download **index.html** and open the saved file in a browser. The editor runs offline.\n\n'+
        'Optional **Glyph-Setup-x64.exe** adds shortcuts to the local page in Windows. The installer is unsigned.\n\n'+
        notes.replaceAll('](docs/','](https://github.com/'+repository+'/blob/'+tag+'/docs/')
             .replaceAll('](tests/','](https://github.com/'+repository+'/blob/'+tag+'/tests/');
      execFileSync('gh',['release','create',tag,...files,sums,'--repo',repository,'--target',ref,
        '--title','ASCII Portrait Studio '+tag,'--notes',body],{stdio:'inherit'});
    }
  }finally{rmSync(dir,{recursive:true,force:true})}
}
if(!publish)console.log('Validated '+repository+' '+tag+' at '+ref+'. No release created.');
