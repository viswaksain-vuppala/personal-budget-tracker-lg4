const { copyFileSync, mkdirSync } = require('node:fs');
const path = require('node:path');

const project = path.resolve(__dirname, '..');
const chartPackage = path.join(project, 'node_modules', 'chart.js');
const destination = path.join(project, 'public', 'vendor', 'chart.js');

mkdirSync(destination, { recursive: true });
copyFileSync(path.join(chartPackage, 'dist', 'chart.umd.js'), path.join(destination, 'chart.umd.js'));
copyFileSync(path.join(chartPackage, 'LICENSE.md'), path.join(destination, 'LICENSE.md'));
