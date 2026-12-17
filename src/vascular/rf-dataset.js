// Import validation and signal-quality inspection only. No acquisition, inversion, or authentication of measurement provenance.
// Observation ordering: frequency-major, then pairs in declared order. Each complex value [real, imaginary].
function validateDataset(input){
 const errors=[],bad=s=>errors.push(s),obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v),nonempty=v=>typeof v==="string"&&v.trim().length>0,date=v=>typeof v==="string"&&Number.isFinite(Date.parse(v));
 if(!obj(input))return {ok:false,errors:["Expected JSON object"]};
 if(input.schema!=="scanit.rf.phantom.v1")bad("Unsupported schema");
 if(!["synthetic","measured-phantom"].includes(input.source))bad("Invalid source (human data not accepted)");
 if(input.subject!=="non-human-phantom")bad("Only declared non-human phantom data permitted");
 if(input.quantity!=="complex-s-parameter"||input.complexConvention!=="re+jim"||input.referenceImpedanceOhm!==50)bad("Expected complex 50-ohm S-parameters");
 if(!obj(input.calibration)||!nonempty(input.calibration.id)||!nonempty(input.calibration.method)||!nonempty(input.calibration.plane)||!date(input.calibration.timestamp))bad("Missing calibration provenance");
 if(!obj(input.geometry)||input.geometry.units!=="mm"||!nonempty(input.geometry.frame))bad("Missing geometry frame");
 const antennas=input.geometry?.antennas;
 if(!Array.isArray(antennas)||antennas.length<2||antennas.length>32||antennas.some(p=>!obj(p)||!nonempty(p.id)||![p.x,p.y,p.z].every(Number.isFinite)||Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))>10000)||new Set(antennas.map(p=>p?.id)).size!==antennas.length)bad("Invalid antenna geometry");
 const f=input.frequenciesHz;
 if(!Array.isArray(f)||f.length<1||f.length>4096||f.some((v,i)=>!Number.isSafeInteger(v)||v<1e6||v>100e9||(i>0&&v<=f[i-1])))bad("Invalid ascending frequency list");
 const pairs=input.pairs,ids=new Set(Array.isArray(antennas)?antennas.map(a=>a?.id):[]);
 if(!Array.isArray(pairs)||pairs.length<1||pairs.length>1024||pairs.some(p=>!obj(p)||!ids.has(p.tx)||!ids.has(p.rx))||new Set(pairs.map(p=>JSON.stringify([p?.tx,p?.rx]))).size!==pairs.length)bad("Invalid ordered TX/RX pairs");
 if(errors.length)return {ok:false,errors};
 const n=f.length*pairs.length;
 if(n>200000)return {ok:false,errors:["Dataset exceeds 200000 complex observations per sweep"]};
 const sweeps=input.sweeps;
 if(!obj(sweeps))return {ok:false,errors:["Missing sweeps"]};
 function checkSweep(s,label){
  if(!obj(s)||s.calibrationId!==input.calibration.id||!date(s.timestamp)||!Array.isArray(s.values)||s.values.length!==n||s.values.some(v=>!Array.isArray(v)||v.length!==2||!v.every(Number.isFinite)||Math.hypot(...v)>2)){bad("Invalid "+label+" sweep or calibration");return false;}return true;
 }
 const r=checkSweep(sweeps.reference,"reference"),s=checkSweep(sweeps.scan,"scan"),p=checkSweep(sweeps.repeat,"repeat");
 if(r&&s&&p&&[sweeps.reference,sweeps.scan,sweeps.repeat].some(v=>Date.parse(v.timestamp)<Date.parse(input.calibration.timestamp)))bad("Sweep predates calibration");
 if(errors.length)return {ok:false,errors};
 const diff=(a,b)=>Math.sqrt(a.reduce((sum,v,i)=>sum+(v[0]-b[i][0])**2+(v[1]-b[i][1])**2,0)/n);
 const ref=sweeps.reference.values,scan=sweeps.scan.values,repeat=sweeps.repeat.values;
 const deltaRms=diff(scan,ref),repeatRms=diff(repeat,ref),refRms=Math.sqrt(ref.reduce((sum,v)=>sum+v[0]**2+v[1]**2,0)/n);
 const warnings=[];
 if(input.source==="synthetic")warnings.push("Synthetic fixture, not instrument data");
 if(repeatRms===0)warnings.push("Zero repeat residual: noise floor cannot be estimated");
 if(repeatRms>0&&deltaRms<3*repeatRms)warnings.push("Scan residual below 3× repeat RMS (exploratory flag only)");
 if(refRms===0)warnings.push("Zero reference RMS");
 return {ok:true,errors:[],warnings,summary:{source:input.source,antennas:antennas.length,pairs:pairs.length,frequencies:f.length,observations:n,minHz:f[0],maxHz:f[f.length-1],deltaRms,repeatRms,refRms,deltaToRepeat:repeatRms>0?deltaRms/repeatRms:null}};
}
const example={
  "schema": "scanit.rf.phantom.v1",
  "source": "synthetic",
  "subject": "non-human-phantom",
  "quantity": "complex-s-parameter",
  "complexConvention": "re+jim",
  "referenceImpedanceOhm": 50,
  "calibration": {
    "id": "synthetic-fixture",
    "method": "simulated example, no instrument",
    "plane": "synthetic port",
    "timestamp": "2026-01-01T00:00:00Z"
  },
  "geometry": {
    "units": "mm",
    "frame": "phantom-local right-handed xyz",
    "antennas": [
      {
        "id": "A",
        "x": -20,
        "y": 0,
        "z": 0
      },
      {
        "id": "B",
        "x": 20,
        "y": 0,
        "z": 0
      }
    ]
  },
  "frequenciesHz": [
    600000000,
    1000000000,
    1400000000
  ],
  "pairs": [
    {
      "tx": "A",
      "rx": "B"
    }
  ],
  "sweeps": {
    "reference": {
      "calibrationId": "synthetic-fixture",
      "timestamp": "2026-01-01T00:01:00Z",
      "values": [
        [
          0.12,
          0.05
        ],
        [
          0.08,
          0.04
        ],
        [
          0.06,
          -0.02
        ]
      ]
    },
    "scan": {
      "calibrationId": "synthetic-fixture",
      "timestamp": "2026-01-01T00:02:00Z",
      "values": [
        [
          0.13,
          0.052
        ],
        [
          0.086,
          0.041
        ],
        [
          0.064,
          -0.018
        ]
      ]
    },
    "repeat": {
      "calibrationId": "synthetic-fixture",
      "timestamp": "2026-01-01T00:03:00Z",
      "values": [
        [
          0.1201,
          0.0502
        ],
        [
          0.0801,
          0.04
        ],
        [
          0.0599,
          -0.0201
        ]
      ]
    }
  }
};
export { validateDataset,example };
