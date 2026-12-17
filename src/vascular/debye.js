// Positive Debye approximation of the project's Gabriel Cole-Cole function; restricted fit band 0.3–3 GHz.
import { dielectric } from './dielectric.js';
function fitDebye(name){
 const tau=[.003,.008,.02,.05,.12,.3,.8,2,5,20,100];
 const fs=Array.from({length:48},(_,i)=>.3*Math.pow(10,i/47)),targets=fs.map(f=>dielectric(name,f)),e0=8.8541878128e-12;
 const y=[],A=Array.from({length:2+tau.length},()=>[]);
 for(let i=0;i<fs.length;i++){
  const w=2*Math.PI*fs[i],p=targets[i],wr=1/Math.max(1,p.er),wi=1/Math.max(1,p.loss);
  y.push((p.er-1)*wr,p.loss*wi);A[0].push(wr,0);A[1].push(0,wi/(w*1e9*e0));
  for(let k=0;k<tau.length;k++){const a=w*tau[k];A[k+2].push(wr/(1+a*a),wi*a/(1+a*a));}
 }
 const x=new Float64Array(A.length),res=Float64Array.from(y);
 for(let it=0;it<8000;it++){let change=0;for(let j=0;j<A.length;j++){const c=A[j];let dot=0,norm=0;for(let k=0;k<c.length;k++){dot+=c[k]*res[k];norm+=c[k]*c[k];}const next=Math.max(0,x[j]+dot/(norm+1e-20)),dx=next-x[j];if(dx!==0){for(let k=0;k<c.length;k++)res[k]-=dx*c[k];x[j]=next;change=Math.max(change,Math.abs(dx)*Math.sqrt(norm));}}if(change<1e-10)break;}
 return {name,epsInf:1+x[0],sigma:x[1],poles:tau.map((t,i)=>({tauNs:t,delta:x[i+2]})).filter(p=>p.delta>1e-5),bandGHz:[.3,3]};
}

function debyeValue(model,f){
 const w=2*Math.PI*f;
 let er=model.epsInf,loss=model.sigma/(w*1e9*8.8541878128e-12);
 for(const p of model.poles){const t=w*p.tauNs;er+=p.delta/(1+t*t);loss+=p.delta*t/(1+t*t);}
 return {er,loss,sigma:loss*w*1e9*8.8541878128e-12};
}
const models={
  "air": {
    "name": "air",
    "epsInf": 1,
    "sigma": 0,
    "poles": [],
    "bandGHz": [
      0.3,
      3
    ]
  },
  "skin": {
    "name": "skin",
    "epsInf": 12.146673864366663,
    "sigma": 0.38626959954890905,
    "poles": [
      {
        "tauNs": 0.003,
        "delta": 6.938220515018347
      },
      {
        "tauNs": 0.008,
        "delta": 9.216082904644168
      },
      {
        "tauNs": 0.02,
        "delta": 9.823237646359573
      },
      {
        "tauNs": 0.12,
        "delta": 2.29792962115349
      },
      {
        "tauNs": 0.3,
        "delta": 3.4110469937074726
      },
      {
        "tauNs": 0.8,
        "delta": 19.282517561462377
      },
      {
        "tauNs": 2,
        "delta": 15.16298114159794
      }
    ],
    "bandGHz": [
      0.3,
      3
    ]
  },
  "fat": {
    "name": "fat",
    "epsInf": 2.9990990391237986,
    "sigma": 0.03419358899216684,
    "poles": [
      {
        "tauNs": 0.003,
        "delta": 0.5941880318592151
      },
      {
        "tauNs": 0.008,
        "delta": 0.8058928654871512
      },
      {
        "tauNs": 0.02,
        "delta": 0.8608201733739574
      },
      {
        "tauNs": 0.05,
        "delta": 0.12262737618648908
      },
      {
        "tauNs": 0.12,
        "delta": 0.10955924203634429
      },
      {
        "tauNs": 0.3,
        "delta": 0.04188171407489754
      },
      {
        "tauNs": 0.8,
        "delta": 0.3143734856214431
      },
      {
        "tauNs": 2,
        "delta": 0.29806409762109853
      }
    ],
    "bandGHz": [
      0.3,
      3
    ]
  },
  "muscle": {
    "name": "muscle",
    "epsInf": 14.883351947431589,
    "sigma": 0.6792740280345586,
    "poles": [
      {
        "tauNs": 0.003,
        "delta": 10.136957619874435
      },
      {
        "tauNs": 0.008,
        "delta": 13.643468013941384
      },
      {
        "tauNs": 0.02,
        "delta": 15.158308468886222
      },
      {
        "tauNs": 0.12,
        "delta": 1.1547443408418
      },
      {
        "tauNs": 0.3,
        "delta": 1.3930054364634703
      },
      {
        "tauNs": 0.8,
        "delta": 6.515058040797488
      },
      {
        "tauNs": 2,
        "delta": 3.004604140155592
      }
    ],
    "bandGHz": [
      0.3,
      3
    ]
  },
  "blood": {
    "name": "blood",
    "epsInf": 12.802358531033988,
    "sigma": 1.1887467221164105,
    "poles": [
      {
        "tauNs": 0.003,
        "delta": 11.267596083456551
      },
      {
        "tauNs": 0.008,
        "delta": 15.636539558828797
      },
      {
        "tauNs": 0.02,
        "delta": 19.972379476537544
      },
      {
        "tauNs": 0.12,
        "delta": 1.6385566419486939
      },
      {
        "tauNs": 0.3,
        "delta": 1.567618019804256
      },
      {
        "tauNs": 0.8,
        "delta": 9.567288362511015
      },
      {
        "tauNs": 2,
        "delta": 4.33251449949448
      }
    ],
    "bandGHz": [
      0.3,
      3
    ]
  },
  "bone": {
    "name": "bone",
    "epsInf": 2.6626372368552245,
    "sigma": 0.05473170030974158,
    "poles": [
      {
        "tauNs": 0.003,
        "delta": 1.8667890141939198
      },
      {
        "tauNs": 0.008,
        "delta": 2.7090942665467517
      },
      {
        "tauNs": 0.02,
        "delta": 3.598299363787215
      },
      {
        "tauNs": 0.05,
        "delta": 1.1818799909161248
      },
      {
        "tauNs": 0.12,
        "delta": 0.5456182907574736
      },
      {
        "tauNs": 0.3,
        "delta": 0.47037375257548203
      },
      {
        "tauNs": 0.8,
        "delta": 1.5127223691835163
      },
      {
        "tauNs": 2,
        "delta": 1.4204979059011735
      }
    ],
    "bandGHz": [
      0.3,
      3
    ]
  },
  "lung": {
    "name": "lung",
    "epsInf": 5.574116286015354,
    "sigma": 0.27419922136968455,
    "poles": [
      {
        "tauNs": 0.003,
        "delta": 3.721708273015553
      },
      {
        "tauNs": 0.008,
        "delta": 5.138702058966346
      },
      {
        "tauNs": 0.02,
        "delta": 6.307543212847501
      },
      {
        "tauNs": 0.12,
        "delta": 1.1310861470122011
      },
      {
        "tauNs": 0.3,
        "delta": 1.0365167166827693
      },
      {
        "tauNs": 0.8,
        "delta": 6.235180932030296
      },
      {
        "tauNs": 2,
        "delta": 3.9925135866489674
      }
    ],
    "bandGHz": [
      0.3,
      3
    ]
  },
  "heart": {
    "name": "heart",
    "epsInf": 12.645331279364136,
    "sigma": 0.6339054253798508,
    "poles": [
      {
        "tauNs": 0.003,
        "delta": 10.392390041387253
      },
      {
        "tauNs": 0.008,
        "delta": 14.338512737240567
      },
      {
        "tauNs": 0.02,
        "delta": 17.699907573836402
      },
      {
        "tauNs": 0.05,
        "delta": 0.412755263340509
      },
      {
        "tauNs": 0.12,
        "delta": 3.8124310273835365
      },
      {
        "tauNs": 0.3,
        "delta": 4.185564260503502
      },
      {
        "tauNs": 0.8,
        "delta": 20.179598345453382
      },
      {
        "tauNs": 2,
        "delta": 12.91253652920075
      }
    ],
    "bandGHz": [
      0.3,
      3
    ]
  },
  "aorta": {
    "name": "aorta",
    "epsInf": 8.4062088745097,
    "sigma": 0.41545743853468103,
    "poles": [
      {
        "tauNs": 0.003,
        "delta": 8.732556815007122
      },
      {
        "tauNs": 0.008,
        "delta": 12.108917467370482
      },
      {
        "tauNs": 0.02,
        "delta": 14.29146171767409
      },
      {
        "tauNs": 0.12,
        "delta": 1.375187196781376
      },
      {
        "tauNs": 0.3,
        "delta": 0.13977044884307344
      },
      {
        "tauNs": 0.8,
        "delta": 9.525860889531746
      },
      {
        "tauNs": 2,
        "delta": 6.8435809137894985
      }
    ],
    "bandGHz": [
      0.3,
      3
    ]
  }
};
export { fitDebye,debyeValue,models };
