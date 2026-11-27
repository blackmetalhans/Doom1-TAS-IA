import fs from 'fs';
fs.copyFileSync('C:/Users/Numpay/tas_doom/map01_tas_ani.lmp', 'C:/Users/Numpay/Desktop/Codes/Doom1-TAS-IA/assets/map01_tas_ani.lmp');
console.log("Copiado map01_tas_ani.lmp (tamaño:", fs.statSync('C:/Users/Numpay/Desktop/Codes/Doom1-TAS-IA/assets/map01_tas_ani.lmp').size, "bytes)");
