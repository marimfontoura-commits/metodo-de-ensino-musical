export function organizeWord(materials, parse) {
  const blocks = [];
  const cuts = [];
  for (const material of materials) {
    cuts.push({start:blocks.length,title:material.title});
    for (const block of material.blocks) {
      if (block.type !== 'Texto' || block.bodyFormat !== 'html') { blocks.push(block); continue; }
      const nodes = [...parse(block.body).body.children];
      if (nodes.length < 2) { blocks.push(block); continue; }
      blocks.push(...nodes.map(node=>({...block,body:node.outerHTML})));
    }
  }
  return {blocks,cuts};
}

export function moveWordCut(cuts, cut, start, total) {
  if (!cuts.includes(cut) || cut.start === 0 || !Number.isInteger(start) || start <= 0 ||
      start >= total || cuts.some(other => other.start === start)) return false;
  cut.start = start;
  cuts.sort((a,b)=>a.start-b.start);
  return true;
}

export function wordMaterials({blocks,cuts}) {
  return cuts.map(({start,title},index) => {
    const selected = blocks.slice(start,cuts[index+1]?.start);
    const grouped = [];
    for (const block of selected) {
      const last = grouped.at(-1);
      if (last?.type === 'Texto' && block.type === 'Texto' && last.bodyFormat === 'html' && block.bodyFormat === 'html') {
        last.body += block.body;
      } else grouped.push({...block});
    }
    return {title:title.trim(),blocks:grouped};
  });
}
