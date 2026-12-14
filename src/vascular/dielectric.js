// Gabriel 1996 four-pole Cole-Cole data, public report AL/OE-TR-1996-0037.
// Transcribed from https://webnir.eu/04-Dosimetry/04-Gabriel.php?lang=gb (CC BY 4.0); times in seconds.
const rows={
  "air": [
    1,
    0,
    []
  ],
  "skin": [
    4,
    0.0002,
    [
      [
        32,
        7.234e-12,
        0
      ],
      [
        1100,
        3.2481e-8,
        0.2
      ]
    ]
  ],
  "fat": [
    2.5,
    0.01,
    [
      [
        3,
        7.958e-12,
        0.2
      ],
      [
        15,
        1.5915e-8,
        0.1
      ],
      [
        33000,
        0.00015916,
        0.05
      ],
      [
        10000000,
        0.007958,
        0.01
      ]
    ]
  ],
  "muscle": [
    4,
    0.2,
    [
      [
        50,
        7.234e-12,
        0.1
      ],
      [
        7000,
        3.5368e-7,
        0.1
      ],
      [
        1200000,
        0.00031831,
        0.1
      ],
      [
        25000000,
        0.002274,
        0
      ]
    ]
  ],
  "blood": [
    4,
    0.7,
    [
      [
        56,
        8.377e-12,
        0.1
      ],
      [
        5200,
        1.3263e-7,
        0.1
      ]
    ]
  ],
  "bone": [
    2.5,
    0.02,
    [
      [
        10,
        1.3263e-11,
        0.2
      ],
      [
        180,
        7.9577e-8,
        0.2
      ],
      [
        5000,
        0.00015916,
        0.2
      ],
      [
        100000,
        0.015915,
        0
      ]
    ]
  ],
  "lung": [
    2.5,
    0.03,
    [
      [
        18,
        7.958e-12,
        0.1
      ],
      [
        500,
        6.3662e-8,
        0.1
      ],
      [
        250000,
        0.00015916,
        0.2
      ],
      [
        40000000,
        0.007958,
        0
      ]
    ]
  ],
  "heart": [
    4,
    0.05,
    [
      [
        50,
        7.958e-12,
        0.1
      ],
      [
        1200,
        1.5916e-7,
        0.05
      ],
      [
        450000,
        0.000072343,
        0.22
      ],
      [
        25000000,
        0.004547,
        0
      ]
    ]
  ],
  "aorta": [
    4,
    0.25,
    [
      [
        40,
        8.842e-12,
        0.1
      ],
      [
        50,
        3.183e-9,
        0.1
      ],
      [
        100000,
        0.00015916,
        0.2
      ],
      [
        10000000,
        0.001592,
        0
      ]
    ]
  ]
};
function dielectric(name,fGHz){
 if(!Object.hasOwn(rows,name)||!Number.isFinite(fGHz)||fGHz<.1||fGHz>10)throw Error("Invalid material or frequency");
 const [eps,staticSigma,poles]=rows[name],w=2*Math.PI*fGHz*1e9,e0=8.8541878128e-12;
 let er=eps,loss=staticSigma/(w*e0);
 for(const [delta,tau,alpha] of poles){const a=Math.pow(w*tau,1-alpha),phi=(1-alpha)*Math.PI/2,re=1+a*Math.cos(phi),im=a*Math.sin(phi),d=re*re+im*im;er+=delta*re/d;loss+=delta*im/d;}
 const sigma=w*e0*loss;
 const k0=w/299792458;
 const attenuation=k0*Math.sqrt(Math.max(0,(Math.hypot(er,loss)-er)/2));
 const beta=k0*Math.sqrt((Math.hypot(er,loss)+er)/2);
 return {er,sigma,loss,attenuationDbCm:attenuation*20/Math.LN10/100,wavelengthMm:2000*Math.PI/beta};
}
function pathLoss(layers,fGHz){
 if(!Array.isArray(layers)||layers.some(l=>!l||!Number.isFinite(l.mm)||l.mm<0))throw Error("Invalid path");
 return layers.reduce((s,l)=>s+dielectric(l.material,fGHz).attenuationDbCm*l.mm/10,0);
}
export { dielectric,pathLoss };
