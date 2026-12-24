// Preload for `expo export` (npm run build:web in cloud/). Metro reads and Expo writes every picture at the same time; with the word
// pictures that is thousands of open files, and Windows stops it with EMFILE. Here at most LIMIT are open at once, the others wait.
const fs = require('fs');

const LIMIT = 256;
const waiting = [];
let open = 0;

function limited(original) {
  return async (...args) => {
    if (open >= LIMIT) await new Promise((resolve) => waiting.push(resolve));
    else open += 1;
    try {
      return await original.apply(fs.promises, args);
    } finally {
      const next = waiting.shift();
      if (next) next(); // the freed place goes straight to the next one
      else open -= 1;
    }
  };
}

fs.promises.readFile = limited(fs.promises.readFile);
fs.promises.writeFile = limited(fs.promises.writeFile);
