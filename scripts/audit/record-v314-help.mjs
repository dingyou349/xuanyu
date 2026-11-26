/** Record chapter metadata and rendered prose from the local v3.14 reference. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';

const [referenceRoot, output, ...requested] = process.argv.slice(2);
if (!referenceRoot || !output) throw Error('Usage: node scripts/audit/record-v314-help.mjs <astrostudyui/src> <output.json> [HelpDoc names]');
const require = createRequire(path.resolve('web/package.json'));
const {build} = require('esbuild');
const {renderToStaticMarkup} = require('react-dom/server');
const {JSDOM} = require('jsdom');
const Module = require('node:module');
const componentRoot = path.resolve(referenceRoot, 'components');
const local=path.resolve(referenceRoot)===path.resolve('web/src');
const helpRoot=local?path.resolve(referenceRoot,'renderers/help'):path.join(componentRoot,'help');
const extension=local?'.tsx':'.js';
const names = requested.length ? requested : fs.readdirSync(helpRoot).filter(name => name.endsWith(`HelpDoc${extension}`)).map(name => name.slice(0, -extension.length)).concat(local?[]:['GuoLaoHelpDoc']);
const files = names.map(name => local?path.join(helpRoot,`${name}${extension}`):path.join(componentRoot, name === 'GuoLaoHelpDoc' ? 'guolao' : 'help', `${name}.js`));
const entry = files.map((file,index) => `import D${index} from ${JSON.stringify(file.replaceAll('\\','/'))};`).join('\n') +
  `\nexport default [${names.map((name,index) => `{name:${JSON.stringify(name)},book:D${index}.book}`).join(',')}];`;
const result = await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'jsx'},bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',loader:{'.js':'jsx','.css':'empty'},alias:{'@':path.resolve('web/src')},nodePaths:[path.resolve('web/node_modules'),path.resolve('node_modules')],logLevel:'silent',plugins:[{
  name:'reference-help-reader',setup(builder){
    builder.onResolve({filter:/^react(?:\/.*)?$/},args => ({path:require.resolve(args.path),external:true}));
    builder.onResolve({filter:/^opencc-js\/dist\/umd\/(?:cn2t|t2cn)\.js$/},args=>({path:path.resolve('web/node_modules',args.path)}));
    builder.onResolve({filter:/(?:^|\/)HelpBook$/},() => ({path:'help-shell',namespace:'reference-help'}));
    builder.onLoad({filter:/.*/,namespace:'reference-help'},() => ({contents:'export default function HelpBook(){return null}',loader:'js'}));
  },
}]});
const compiled = new Module(path.resolve('web/help-reference-reader.cjs'));
compiled.filename = path.resolve('web/help-reference-reader.cjs');
compiled.paths = require.resolve.paths('react');
compiled._compile(result.outputFiles[0].text,compiled.filename);
const documents = compiled.exports.default.map(({name,book},index) => {
  if (!book?.groups?.length) throw Error(`Reference book missing: ${name}`);
  return {name,source:path.relative(path.resolve(referenceRoot),files[index]).replaceAll('\\','/'),sha256:crypto.createHash('sha256').update(fs.readFileSync(files[index])).digest('hex'),title:book.title,
    groups:book.groups.map(group=>({key:group.key,label:group.label,chapters:group.chapters.map(chapter=>{
      const dom = new JSDOM(renderToStaticMarkup(chapter.render()));
      // Ordered-list markers are CSS-generated in the local shared component.
      dom.window.document.querySelectorAll('.horosa-help-step-no').forEach(node=>node.remove());
      const text = dom.window.document.body.textContent.replace(/\s+/g,' ').trim();
      dom.window.close();
      if (!text) throw Error(`Empty reference chapter: ${name}/${chapter.key}`);
      return {key:chapter.key,label:chapter.label,...(chapter.aliases?{aliases:chapter.aliases}:{}),text};
    })}))};
});
fs.writeFileSync(output,JSON.stringify({version:local?'local-working-tree':'v3.14.0',normalization:'Collapsed layout whitespace; presentation-only ordered-list markers omitted.',documents},null,2)+'\n');
console.log(JSON.stringify({documents:documents.length,chapters:documents.flatMap(doc=>doc.groups.flatMap(group=>group.chapters)).length,output}));
