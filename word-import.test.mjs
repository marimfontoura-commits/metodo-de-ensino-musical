import {test} from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';
import {convertWord, planWordBatches} from './word-import.mjs';
import {organizeWord,moveWordCut,wordMaterials} from './word-organizer.mjs';
import {memoryStore} from './local-store.mjs';

const dom = new JSDOM('');
const parser = new dom.window.DOMParser();
const parse = markup => parser.parseFromString(markup,'text/html');
const convert = (arrayBuffer, filename = 'Aula de técnica.docx', reduceImage) => convertWord(arrayBuffer, {
  filename, parse, reduceImage, clean: markup => parse(markup).body
});
const paragraph = (text, style = '') => '<w:p>' +
  (style ? '<w:pPr><w:pStyle w:val="' + style + '"/></w:pPr>' : '') +
  '<w:r><w:t>' + text + '</w:t></w:r></w:p>';
const image = '<w:r><w:drawing><wp:inline><wp:docPr id="1" name="Imagem" descr="Teclado musical"/>' +
  '<a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip r:embed="rId1"/></pic:blipFill></pic:pic></a:graphicData></a:graphic>' +
  '</wp:inline></w:drawing></w:r>';
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aAYkAAAAASUVORK5CYII=';

async function word(body, picture = Buffer.from(png,'base64'), footnotes = '') {
  const zip = new JSZip();
  zip.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="main" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/_rels/document.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/test.png"/></Relationships>');
  zip.file('word/media/test.png',picture);
  zip.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>' + body + '</w:body></w:document>');
  if (footnotes) {
    zip.file('word/footnotes.xml','<w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' + footnotes + '</w:footnotes>');
  }
  return zip.generateAsync({type:'arraybuffer'});
}

test('converte títulos repetidos, tabelas, imagens e texto na ordem do Word', async () => {
  const output = await convert(await word(
    paragraph('Ritmo','Heading1') + paragraph('Vamos começar','Heading2') +
    '<w:p><w:r><w:t>Antes</w:t></w:r>' + image + '<w:r><w:t>Depois</w:t></w:r></w:p>' +
    '<w:tbl><w:tr><w:tc>' + paragraph('Célula') + '</w:tc></w:tr></w:tbl>' +
    paragraph('Ritmo','Heading1') + paragraph('Segundo material')
  ));
  assert.deepEqual(output.materials.map(item=>item.title),['Ritmo','Ritmo']);
  const [before, picture, after] = output.materials[0].blocks;
  assert.match(before.body,/<h2>Vamos começar<\/h2>/);
  assert.match(before.body,/Antes/);
  assert.deepEqual(picture,{type:'Imagem',body:'data:image/png;base64,'+png,alt:'',decorative:true});
  assert.doesNotMatch(output.warnings.join(' '), /texto alternativo/);
  assert.match(after.body,/Depois.*<table>.*Célula/s);
  assert.match(output.materials[1].blocks[0].body,/Segundo material/);
});

test('converte notas de rodapé em glossário no trecho de origem e preserva notas sem termo', async () => {
  const ref = id => '<w:r><w:footnoteReference w:id="' + id + '"/></w:r>';
  const note = (id, definition) => '<w:footnote w:id="' + id + '">' + paragraph(definition) + '</w:footnote>';
  const output = await convert(await word(
    paragraph('Coros','Heading1') +
    '<w:p><w:r><w:t xml:space="preserve">Para coros mis</w:t></w:r>' +
    '<w:r><w:rPr><w:b/></w:rPr><w:t>tos</w:t></w:r>' + ref(1) +
    '<w:r><w:t xml:space="preserve">, em posição</w:t></w:r>' + ref(2) + '</w:p>' +
    '<w:p>' + ref(3) + '<w:r><w:t>Sem termo anterior</w:t></w:r></w:p>',
    undefined,
    note(1,'Coros com vozes graves e agudas.') + note(2,'Distribuição das notas do acorde.') + note(3,'Nota sem palavra de referência.')
  ));
  const body = parse(output.materials[0].blocks[0].body).body;
  const terms = [...body.querySelectorAll('[data-glossary]')];
  assert.deepEqual(terms.map(term => [term.textContent,term.dataset.glossary]), [
    ['mistos','Coros com vozes graves e agudas.'],
    ['posição','Distribuição das notas do acorde.']
  ]);
  assert.equal(terms[0].querySelector('strong')?.textContent,'tos');
  assert.equal(body.querySelector('p').textContent,'Para coros mistos, em posição');
  assert.match(body.querySelector('li').textContent,/Nota sem palavra de referência/);
  assert.equal(body.querySelectorAll('li').length,1);
  assert.match(output.warnings.join(' '),/notas de rodapé precisam de revisão/);
});

test('trata documentos sem Título 1, vazios, corrompidos e com imagem grande', async () => {
  assert.deepEqual((await convert(await word(paragraph('Som','Heading2') + paragraph('Conteúdo')))).materials.map(item=>item.title),['Som']);
  assert.equal((await convert(await word(paragraph('Conteúdo')))).materials[0].title,'Aula de técnica');
  await assert.rejects(convert(await word('')), /não tem texto/);
  await assert.rejects(convert(new ArrayBuffer(5)));
  await assert.rejects(convert(await word('<w:p>'+image+'</w:p>',Buffer.alloc(5_000_001))),/excede 5 MB/);
  const optimized = await convert(await word('<w:p>'+image+'</w:p>',Buffer.alloc(5_000_000)), undefined, async source => {
    assert.ok(source.startsWith('data:image/png;base64,'));
    return 'data:image/png;base64,' + png;
  });
  assert.equal(optimized.materials[0].blocks[0].body, 'data:image/png;base64,' + png);
  assert.match(optimized.warnings.join(' '),/reduzidas/);
});

test('só professor importa; lote inválido é atômico e reenvio não duplica', async () => {
  const bundle = await build({entryPoints:['course.mjs'],bundle:true,write:false,format:'esm',platform:'node'});
  const {handleCourse} = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
  const memory = memoryStore();
  const store = {read:()=>memory.read('course'),write:(data,etag)=>memory.write('course',data,etag)};
  const teacher = {id:'professor',email:'Professor',roles:['editor']};
  const student = {id:'aluno',email:'Aluno',roles:[]};
  const call = (user, body) => handleCourse(new Request('https://local.test/api/course', body
    ? {method:'POST',body:JSON.stringify(body)} : undefined),user,store);
  const lessonId = 'ritmo';
  const batchId = '55f6d222-64f9-4c45-b201-3e6b647adfc0';
  const {materials} = await convert(await word(paragraph('Pulso','Heading1') + paragraph('Primeiro') +
    paragraph('Pausa','Heading1') + paragraph('Segundo') + '<w:p>' + image + '</w:p>'));
  const action = {kind:'import-word', lessonId, batchId, materials};
  assert.equal((await call(student,action)).status,403);
  assert.equal((await call(teacher,{...action,materials:[...materials,{title:'Inválido',blocks:[]}]})).status,400);
  assert.equal(await memory.read('course'),null);
  const results = await Promise.all([call(teacher,action),call(teacher,action)]);
  assert.ok(results.every(result=>result.ok));
  const {editorCourse} = await (await call(teacher)).json();
  const imported = editorCourse[0].materials.filter(item=>item.id.startsWith(batchId));
  assert.deepEqual(imported.map(({title,published})=>[title,published]),[['Pulso',false],['Pausa',false]]);
  assert.equal(imported[0].versions[0].description,'Importado do Word.');
  assert.ok(!(await (await call(student)).json()).course[0].materials.some(item=>item.id.startsWith(batchId)));
  const metadata = {kind:'publish',lessonId,id:imported[1].id,base:1,cursor:1};
  const originalBlocks = imported[1].blocks;
  const imageWithoutAlt = {...originalBlocks.find(block=>block.type==='Imagem'),alt:''};
  const importAnother = (batchId, decorative) => call(teacher,{...action,batchId,materials:[
    {title:'Imagem sem descrição',blocks:[{...imageWithoutAlt,decorative}]}
  ]});
  const plainBatch = '55f6d222-64f9-4c45-b201-3e6b647adfc1';
  const decorativeBatch = '55f6d222-64f9-4c45-b201-3e6b647adfc2';
  assert.ok((await importAnother(plainBatch,false)).ok);
  assert.ok((await importAnother(decorativeBatch,true)).ok);
  assert.equal((await call(teacher,{...metadata,id:plainBatch+'-0'})).status,400);
  assert.equal((await call(teacher,{...metadata,id:decorativeBatch+'-0'})).status,200);
  const publish = await call(teacher,{kind:'publish',lessonId,id:imported[1].id,base:1,cursor:1});
  assert.equal(publish.status,200);
  const visible = (await (await call(student)).json()).course[0].materials.find(item=>item.id===imported[1].id);
  assert.equal(visible.blocks.find(block=>block.type==='Imagem').body,'data:image/png;base64,'+png);
});


test('envia materiais em lotes sem criar divisões editoriais', () => {
  const block={type:'Texto',body:'a'.repeat(750)};
  const materials = ['Introdução','Prática','Revisão'].map(title=>({title,blocks:[block]}));
  const batches = planWordBatches(materials,1600);
  assert.deepEqual(batches.flat(),materials);
  assert.ok(batches.length>1);
  assert.ok(batches.every(batch=>new TextEncoder().encode(JSON.stringify(batch)).byteLength<=1600));
  assert.throws(()=>planWordBatches([{title:'Longo',blocks:[block,block,block]}],1600),/Divida esse material/);
  assert.deepEqual(planWordBatches(Array.from({length:51},()=>materials[1])).map(batch=>batch.length),[50,1]);
});

test('move divisões entre parágrafos e imagens e preserva os títulos editados', () => {
  const picture={type:'Imagem',body:'exemplo',alt:'Teclado'};
  const layout=organizeWord([
    {title:'Original',blocks:[{type:'Texto',bodyFormat:'html',body:'<p>Um</p><h2>Dois</h2>'},picture]},
    {title:'Segue',blocks:[{type:'Texto',bodyFormat:'html',body:'<p>Três</p>'}]}
  ],parse);
  const cut=layout.cuts[1];
  cut.title='Prática';
  assert.equal(moveWordCut(layout.cuts,cut,0,layout.blocks.length),false);
  assert.equal(moveWordCut(layout.cuts,cut,1,layout.blocks.length),true);
  const output=wordMaterials(layout);
  assert.deepEqual(output.map(item=>item.title),['Original','Prática']);
  assert.equal(output[0].blocks[0].body,'<p>Um</p>');
  assert.equal(output[1].blocks[0].body,'<h2>Dois</h2>');
  assert.deepEqual(output[1].blocks[1],picture);
  layout.cuts.pop();
  assert.equal(wordMaterials(layout).length,1);
});
