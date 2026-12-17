// The graph sends silence to the output. Only explicit recording windows emit input.
class ScanItCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.armed=false;
    this.block=new Float32Array(2048);
    this.index=0;
    this.port.onmessage=({data})=>{
      this.armed=data==="record";
      this.index=0;
    };
  }
  process(inputs,outputs) {
    for(const channel of outputs[0]||[]) channel.fill(0);
    if(!this.armed)return true;
    const channel=inputs[0]?.[0];
    if(!channel?.length)return true;
    let offset=0;
    while(offset<channel.length){
      if(this.index===0)this.at=currentFrame+offset;
      const count=Math.min(this.block.length-this.index,channel.length-offset);
      this.block.set(channel.subarray(offset,offset+count),this.index);
      this.index+=count;
      offset+=count;
      if(this.index===this.block.length){
        this.port.postMessage({at:this.at,samples:this.block},[this.block.buffer]);
        this.block=new Float32Array(2048);
        this.index=0;
      }
    }
    return true;
  }
}
registerProcessor("scanit-input",ScanItCapture);
