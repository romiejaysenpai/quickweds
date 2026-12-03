/** Apply semantic wedding fields to inert presentation data. Never execute source code. */
const textOf = n => typeof n === 'string' ? n : n.children.map(textOf).join('');
const time = /\b\d{1,2}:\d{2}(?:\s*[ap]m)?\b/i;
export function bindPixaroFields(tree) {
  function walk(node, context = {}) {
    if (typeof node === 'string') return;
    const section = node.section || context.section, cls = node.className;
    const text = textOf(node).replace(/\s+/g, ' ').trim();
    let reception = context.reception;
    if (section === 'venue' && /reception|celebration/i.test(text) && !/ceremony|where|location|the celebration/i.test(text) && text.length < 1500) reception = true;
    if (section === 'venue' && /ceremony/i.test(text) && !/reception/i.test(text)) reception = false;
    if (section === 'venue') node.attrs['data-venue-role'] = reception ? 'reception' : 'ceremony';
    const elements = node.children.filter(c => typeof c !== 'string');
    const leaf = !elements.length;
    let row = context.row;
    if (section === 'timeline' && elements.filter(c => time.test(textOf(c)) && textOf(c).length < 350).length >= 2) {
      node.repeat = 'timeline';
      for (const child of elements) if (time.test(textOf(child)) && textOf(child).length < 350) child.row = 'timeline';
    }
    if (node.row) row = node.row;
    if (leaf && text) {
      if (row === 'menu' && /course-name/.test(cls)) node.binding = 'row.time';
      if (row === 'timeline') {
        if (time.test(text)) node.binding = 'row.time';
        else if (/h[3-6]|strong|b$/.test(node.tag) || /title/.test(cls)) node.binding = 'row.title';
        else if (/p|span|small/.test(node.tag) && !/Act |Finale|Intermission/i.test(text)) node.binding = /place|detail/.test(cls) ? 'row.detail' : 'row.title';
      } else if (section === 'venue') {
        if (/card-n\b|vc-n\b|tag-n\b|ven-name|venue\b/.test(cls) && !/section|sec-/.test(cls) || node.tag === 'h2' && /^(?:Villa|Château|Chateau)/.test(text)) node.binding = reception ? 'receptionVenue' : 'venue';
        else if (/card-p\b|vc-p\b|tag-p\b|ven-place|address|addr/.test(cls) || /(?:Via |Strada |Route |Allée |Calle |Road|Gardens,|Lane|Piazza|Carretera)/.test(text)) node.binding = reception ? 'receptionAddress' : 'address';
        else if (/place|location/.test(cls) || /^(?:Provence|Florence|Luberon|Tuscany)/.test(text)) node.binding = 'destination';
        else if (time.test(text)) node.binding = reception ? 'receptionTime' : 'time';
        else if (/ceremony and the celebration will take place/.test(text)) node.binding = 'venue';
      } else if (section === 'welcome-event') {
        if (/body/.test(cls)) node.binding = 'recovery';
        else if (/venue/.test(cls)) node.binding = 'welcomeVenue';
        else if (/small/.test(cls)) node.binding = 'welcomeAddress';
        else if (/label/.test(cls) && !/join us/i.test(text)) node.binding = 'welcomeDate';
      }
      if (section === 'attire') {
        if (/code\b|card-t\b/.test(cls) || /^(?:Black tie|Formal Attire|Garden formal|Formal · Garden elegance)$/i.test(text)) node.binding = 'dressCode';
        else if (/flowing|floor.length|long.*dress|tuxedo|light suit|deep or neutral|Suit,|Suit in/i.test(text)) node.binding = /suit|tuxedo/i.test(text) ? 'menNotes' : 'womenNotes';
        else if (/\b(?:rg-p|pl-sub)\b/.test(cls)) node.binding = 'attireNotes';
      }
      if (section === 'gift' && /\b(?:rg-p|pl-sub)\b/.test(cls)) node.binding = 'giftNote';
      if (/^\d{1,2}\s*[.·/-]\s*\d{1,2}\s*[.·/-]\s*\d{4}$/.test(text)) node.binding = 'dateNumeric';
      if (/sd-day/.test(cls)) node.binding = 'day';
      if (/sd-time/.test(cls)) node.binding = 'time';
      if (/cal-month/.test(cls)) node.binding = 'monthYear';
    }
    if (section === 'venue' && /\bps-cap\b/.test(cls)) node.children = node.children.map(c => typeof c === 'string' && c.trim() ? `{{${reception ? 'receptionVenue' : 'venue'}}}` : c);
    if (/(?:^|-)(?:count|cd)$/.test(cls)) {
      const digits = []; const collect = n => { if(typeof n === 'string')return;if(!n.children.some(c=>typeof c!=='string')&&/^\d+$/.test(textOf(n).trim()))digits.push(n);n.children.forEach(collect); };collect(node);
      if(digits.length===4)digits.forEach((n,i)=>n.binding=`count.${['days','hours','minutes','seconds'][i]}`);
    }
    node.children.forEach(child => walk(child, { section, row, reception }));
  }
  walk(tree); return tree;
}
