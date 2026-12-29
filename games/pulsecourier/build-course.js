// 標準コースを計算して course.js に書き出す: node build-course.js
const fs = require('fs'), path = require('path');
const course = require('./core.js').generate();
fs.writeFileSync(path.join(__dirname, 'course.js'),
  `/* build-course.js が作るファイル。直接編集しない。 */\nconst PULSE_COURSE = ${JSON.stringify(course)};\nif(typeof module !== 'undefined') module.exports = PULSE_COURSE;\n`);
