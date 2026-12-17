import {spawnSync} from "node:child_process";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
const dir=mkdtempSync(join(tmpdir(),"scanit-check-"));
try {
  const bin=join(dir,"check");
  const compile=spawnSync("swiftc",["-parse-as-library","native-bench/Sources/BenchDSP.swift","native-bench/Tests/CheckNativeSignal.swift","-o",bin],{stdio:"inherit"});
  if(compile.error?.code==="ENOENT"){
    console.log("Swift compiler unavailable. Native signal checks skipped.");
  }else{
    if(compile.status!==0)throw Error("Swift signal test build failed");
    if(spawnSync(bin,[],{stdio:"inherit"}).status!==0)throw Error("Swift signal test failed");
  }
}finally{rmSync(dir,{recursive:true,force:true})}
