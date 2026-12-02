/* Konstruo bemutató-háttér. A modulok eredetileg szerverhívásokkal dolgoztak (/api/...),
   a nyilvános bemutató mögött viszont nincs szerver, ezért ezek a funkciók nem működtek.
   Ez a fájl a böngészőben válaszol helyettük, a képernyőn látható mintaadatokból:
     Jegyzőkönyv: /api/transcribe, /api/process, /api/export/excel, /api/export/word
     Csapat, Mérnök, Projektvezető: /api/ai (asszisztens, riport, összefoglaló, javaslatok)
     mindenhol: /api/feedback
   Semmi nem megy ki a gépről. A válaszok kitalált mintaadatok, nem valódi AI-kimenet. */
(function () {
  'use strict';
  var MOD = (document.currentScript && document.currentScript.dataset.module) || '';
  var realFetch = window.fetch.bind(window);
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function json(o) { return new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } }); }
  function fold(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function ft(n) {
    n = Number(n) || 0;
    if (Math.abs(n) >= 1e9) return (n / 1e9).toFixed(2).replace('.', ',') + ' Mrd Ft';
    if (Math.abs(n) >= 1e6) return Math.round(n / 1e6).toLocaleString('hu-HU') + ' M Ft';
    return Math.round(n).toLocaleString('hu-HU') + ' Ft';
  }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function plus(days) { var d = new Date(); d.setDate(d.getDate() + days); return iso(d); }

  /* ================= Jegyzőkönyv ================= */
  function samples() { return window.__kSamples || []; }
  function segments(raw) {
    var t = 0;
    return String(raw || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean).map(function (l, i) {
      var len = Math.max(6, Math.round(l.split(/\s+/).length / 2.4)), s = { id: i, startTime: t, endTime: t + len, text: l };
      t += len + 1; return s;
    });
  }
  function sampleByTranscript(tr) {
    var head = String(tr || '').slice(0, 70);
    return samples().filter(function (s) { return s.rawTranscript && s.rawTranscript.slice(0, 70) === head; })[0];
  }
  function sampleIndex(s) { var i = samples().indexOf(s); return i < 0 ? 0 : i; }

  /* A mintaértekezlet betöltésekor a modul ezt hívja: a minta kap leiratszegmenseket és mintafelvételt,
     így a Felvétel és az Átírás lépés sem üres. */
  window.KonstruoDemo = {
    sample: function (s) {
      var n = sampleIndex(s) + 1, out = {};
      for (var k in s) out[k] = s[k];
      out.segments = segments(s.rawTranscript);
      out.audioFileName = 'heti_kooperacio_minta_' + n + '.m4a';
      out.audioBlob = new Blob(['konstruo-minta-' + n], { type: 'audio/mp4' });
      return out;
    },
    audioUrl: function (session) {
      var m = session && /minta_(\d)\.m4a$/.exec(session.audioFileName || '');
      return m ? '/k/audio/minta-' + m[1] + '.m4a' : null;
    }
  };

  function transcribe(body) {
    var f = body && body.get && body.get('audio'), name = (f && f.name) || '';
    var m = /minta[_-](\d)/.exec(name), all = samples();
    var s = all[m ? +m[1] - 1 : 0] || all[0];
    var raw = s ? s.rawTranscript : 'Kovács István: Kollégák, nyissuk meg a mai kooperációs értekezletet.\nNagy Péter: Az anyagbeszerzés két hetet késik, új szállítási időpontot kérek a beszállítótól.\nSzabó Andrea: Az ütemtervet a módosított határidővel frissítem. Felelős: Szabó Andrea, határidő egy hét.';
    return wait(2200).then(function () { return json({ segments: segments(raw), rawTranscript: raw }); });
  }

  function processTranscript(b) {
    var s = sampleByTranscript(b.transcript);
    if (s) return { agendaItems: s.agendaItems, actionItems: s.allActionItems, participantSummaries: s.participantSummaries };
    /* saját (beillesztett) szöveg: egyszerű szabályok szerint bontjuk napirendre és feladatokra */
    var lines = String(b.transcript || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) {
      var m = /^([^:]{3,40}):\s*(.+)$/.exec(l);
      return m ? { who: m[1].trim(), text: m[2].trim() } : { who: '', text: l };
    });
    var people = (b.participants || []), agenda = [], actions = [], per = Math.max(2, Math.ceil(lines.length / Math.min(4, Math.max(1, Math.round(lines.length / 3)))));
    for (var i = 0; i < lines.length; i += per) {
      var g = lines.slice(i, i + per), first = g[0].text, who = [];
      g.forEach(function (x) { if (x.who && who.indexOf(x.who) < 0) who.push(x.who); });
      agenda.push({
        title: first.split(/[.!?]/)[0].split(/\s+/).slice(0, 7).join(' '),
        summary: g.map(function (x) { return x.text; }).join(' ').split(/(?<=[.!?])\s+/).slice(0, 2).join(' '),
        decisions: g.filter(function (x) { return /határozat|döntés|megállapod|elfogad|módosít|jóváhagy/i.test(x.text); }).slice(0, 2).map(function (x) { return x.text.replace(/^határozat:\s*/i, ''); }),
        involvedParticipants: who
      });
    }
    lines.forEach(function (x) {
      if (actions.length < 8 && /felelős|határidő|vállal|megrendel|beszerz|elkészít|küld|ellenőriz|intéz|kérte|kérem|szükséges/i.test(x.text)) {
        var r = /felelős:\s*([^,.;]+)/i.exec(x.text);
        actions.push({
          description: x.text.split(/(?<=[.!?])\s+/)[0].replace(/^(határozat|felelős):\s*/i, ''),
          responsible: (r && r[1].trim()) || x.who || (people[0] && people[0].name) || 'Nincs megadva',
          deadline: plus(7), priority: /azonnal|sürgős|kritikus|késik|csúsz/i.test(x.text) ? 'high' : 'medium', status: 'nyitott'
        });
      }
    });
    if (!actions.length && lines.length) actions.push({ description: lines[lines.length - 1].text.split(/(?<=[.!?])\s+/)[0], responsible: lines[lines.length - 1].who || (people[0] && people[0].name) || 'Nincs megadva', deadline: plus(7), priority: 'medium', status: 'nyitott' });
    var sums = people.map(function (p) {
      var said = lines.filter(function (x) { return x.who && fold(x.who).indexOf(fold(p.name).split(' ').slice(-2).join(' ')) > -1; });
      return {
        name: p.name, company: p.company || '',
        summary: said.length ? said[0].text.split(/(?<=[.!?])\s+/)[0] : 'Részt vett az értekezleten, külön feladatot nem kapott.',
        assignedTasks: actions.filter(function (a) { return fold(a.responsible) === fold(p.name); }).map(function (a) { return a.description.split(/\s+/).slice(0, 6).join(' '); }),
        raisedIssues: said.filter(function (x) { return /probléma|késik|csúsz|hiány|kockázat/i.test(x.text); }).slice(0, 2).map(function (x) { return x.text.split(/\s+/).slice(0, 8).join(' '); })
      };
    });
    return { agendaItems: agenda, actionItems: actions, participantSummaries: sums };
  }

  /* ---- valódi .docx és .xlsx fájl a böngészőben (tömörítés nélküli ZIP) ---- */
  var CRC = (function () { var t = [], c; for (var n = 0; n < 256; n++) { c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files, type) {
    var enc = new TextEncoder(), parts = [], central = [], off = 0;
    files.forEach(function (f) {
      var name = enc.encode(f[0]), data = enc.encode(f[1]), crc = crc32(data);
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true);
      h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, 0, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      parts.push(h.buffer, name, data); central.push(c.buffer, name);
      off += 30 + name.length + data.length;
    });
    var size = 0; central.forEach(function (x) { size += x.byteLength || x.length; });
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(central, [e.buffer]), { type: type });
  }
  function x(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  var PRI = { high: 'Magas', medium: 'Közepes', low: 'Alacsony' };

  function docx(s) {
    function p(text, o) {
      o = o || {};
      return '<w:p><w:pPr>' + (o.center ? '<w:jc w:val="center"/>' : '') + '<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after == null ? 100 : o.after) + '"/>' +
        (o.indent ? '<w:ind w:left="' + o.indent + '"/>' : '') + '</w:pPr><w:r><w:rPr>' + (o.bold ? '<w:b/>' : '') + (o.color ? '<w:color w:val="' + o.color + '"/>' : '') +
        '<w:sz w:val="' + (o.size || 21) + '"/></w:rPr><w:t xml:space="preserve">' + x(text) + '</w:t></w:r></w:p>';
    }
    function cell(text, w, bold, fill) {
      return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + fill + '"/>' : '') + '</w:tcPr>' + p(text, { bold: bold, size: 18, after: 40 }) + '</w:tc>';
    }
    var b = p('KOOPERÁCIÓS ÉRTEKEZLETI JEGYZŐKÖNYV', { bold: true, size: 30, center: true, after: 60 }) +
      p(s.title || '', { size: 24, center: true, after: 240, color: '1863DC', bold: true }) +
      p('Projekt: ' + (s.projectName || s.title || '')) + p('Dátum: ' + (s.date || '')) + p('Helyszín: ' + (s.location || ''), { after: 200 }) +
      p('Résztvevők', { bold: true, size: 24, before: 160 });
    (s.participants || []).forEach(function (pt, i) { b += p((i + 1) + '. ' + pt.name + (pt.company ? ', ' + pt.company : '') + (pt.role ? ' (' + pt.role + ')' : ''), { indent: 280, after: 40 }); });
    b += p('Napirendi pontok', { bold: true, size: 24, before: 240 });
    (s.agendaItems || []).forEach(function (a, i) {
      b += p((i + 1) + '. ' + a.title, { bold: true, before: 140 }) + p(a.summary || '', { indent: 280 });
      (a.decisions || []).forEach(function (d) { b += p('Határozat: ' + d, { indent: 560, after: 40 }); });
    });
    b += p('Feladatok', { bold: true, size: 24, before: 240 });
    var W = [520, 4300, 1900, 1400, 1100], rows = '<w:tr>' + ['#', 'Feladat', 'Felelős', 'Határidő', 'Prioritás'].map(function (h, i) { return cell(h, W[i], true, 'DCE6F7'); }).join('') + '</w:tr>';
    (s.allActionItems || []).forEach(function (a, i) {
      rows += '<w:tr>' + [i + 1, a.description, a.responsible, a.deadline, PRI[a.priority] || a.priority || ''].map(function (v, j) { return cell(v, W[j]); }).join('') + '</w:tr>';
    });
    var bd = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (k) { return '<w:' + k + ' w:val="single" w:sz="4" w:space="0" w:color="9AA5B8"/>'; }).join('');
    b += '<w:tbl><w:tblPr><w:tblW w:w="9220" w:type="dxa"/><w:tblBorders>' + bd + '</w:tblBorders></w:tblPr>' + rows + '</w:tbl>';
    b += p('A jegyzőkönyv a Konstruo bemutató rendszerében készült, mintaadatokból.', { size: 16, color: '808080', before: 320 });
    return zip([
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
      ['word/document.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + b + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>']
    ], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  }

  function xlsx(s) {
    function col(i) { return String.fromCharCode(65 + i); }
    function sheet(widths, rows) {
      var out = '<cols>' + widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols><sheetData>';
      rows.forEach(function (r, ri) {
        out += '<row r="' + (ri + 1) + '">' + r.map(function (v, ci) {
          return '<c r="' + col(ci) + (ri + 1) + '" t="inlineStr" s="' + (ri === 0 ? 1 : 0) + '"><is><t xml:space="preserve">' + x(v) + '</t></is></c>';
        }).join('') + '</row>';
      });
      return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + out + '</sheetData></worksheet>';
    }
    var comp = {}; (s.participants || []).forEach(function (p) { comp[p.name] = p.company || ''; });
    var tasks = [['#', 'Feladat', 'Felelős', 'Cég', 'Határidő', 'Prioritás', 'Állapot']];
    (s.allActionItems || []).slice().sort(function (a, b) { return (comp[a.responsible] || '').localeCompare(comp[b.responsible] || '', 'hu'); })
      .forEach(function (a, i) { tasks.push([i + 1, a.description, a.responsible, comp[a.responsible] || '', a.deadline, PRI[a.priority] || a.priority || '', a.status || 'nyitott']); });
    var agenda = [['#', 'Napirendi pont', 'Összefoglaló', 'Határozatok', 'Érintettek']];
    (s.agendaItems || []).forEach(function (a, i) { agenda.push([i + 1, a.title, a.summary || '', (a.decisions || []).join(' | '), (a.involvedParticipants || []).join(', ')]); });
    var people = [['#', 'Név', 'Cég', 'Beosztás', 'E-mail']];
    (s.participants || []).forEach(function (p, i) { people.push([i + 1, p.name, p.company || '', p.role || '', p.email || '']); });
    var ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    return zip([
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        [1, 2, 3].map(function (n) { return '<Override PartName="/xl/worksheets/sheet' + n + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + rel + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="' + ns + '" xmlns:r="' + rel + '"><sheets><sheet name="Feladatok" sheetId="1" r:id="rId1"/><sheet name="Napirend" sheetId="2" r:id="rId2"/><sheet name="Résztvevők" sheetId="3" r:id="rId3"/></sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        [1, 2, 3].map(function (n) { return '<Relationship Id="rId' + n + '" Type="' + rel + '/worksheet" Target="worksheets/sheet' + n + '.xml"/>'; }).join('') +
        '<Relationship Id="rId4" Type="' + rel + '/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="' + ns + '"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCE6F7"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
      ['xl/worksheets/sheet1.xml', sheet([5, 60, 22, 26, 13, 11, 12], tasks)],
      ['xl/worksheets/sheet2.xml', sheet([5, 38, 70, 60, 40], agenda)],
      ['xl/worksheets/sheet3.xml', sheet([5, 26, 30, 34, 34], people)]
    ], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }

  /* ================= AI-funkciók (Csapat, Mérnök, Projektvezető) ================= */
  var NOTE = '\n\n(Bemutató válasz a mintaadatok alapján.)';

  function chat(b) {
    var q = fold(b.message), n = (b.userName || '').split(' ').slice(-1)[0] || '';
    if (/feladat|teendo|lista/.test(q) && !/holnap/.test(q)) return 'A mai nyitott feladatok a Horizont Irodaház projekten:\n\n1. 3. emelet betonozása, 65 százalék, felelős Balogh Ferenc\n2. 5. emelet szerkezeti terveinek felülvizsgálata, 45 százalék, felelős Szabó András\n3. Homlokzati állvány építése a D szektorban, 70 százalék, felelős Kiss Zoltán\n\nÖsszesen 12 aktív feladat van, ebből 4 sürgős. A részletek a Feladatok nézetben szűrhetők felelős és állapot szerint.';
    if (/allapot|osszefoglal|hol tart|statusz.*projekt|projekt.*statusz/.test(q)) return 'A Horizont Irodaház készültsége 34 százalék, a szerkezetépítés a 3. és az 5. emelet között tart. A költségvetés 12,8 milliárd forint, a tervezett befejezés 2027. június.\n\nMa 87 fő dolgozik a helyszínen. 12 feladat aktív, 10 lezárult, 4 sürgős. A betonozás a D szekcióban elkészült, holnap az E szekció következik.';
    if (/problema|gond|akadaly|kockazat/.test(q)) return 'A mai jelentésekben két tétel igényel figyelmet:\n\n1. A D3 oszlopnál javítás szükséges. Fehér István injektálásos megoldást javasol, a költségbecslés 280 000 Ft + ÁFA.\n2. Az acélszerkezeti szállító megerősítette a szállítást, de a darukapacitást le kell foglalni rá.\n\nAz állványellenőrzés rendben lezárult, a biztonsági pontok megfelelnek.';
    if (/holnap|terv/.test(q)) return 'Javasolt holnapi sorrend:\n\n08.00 Heti koordinációs megbeszélés a tárgyalóban\n10.00 Megrendelői bejárás, előtte a terület rendezése, védőfelszerelés kötelező\nNapközben az E szekció betonozása, a D szekció utókezelése\nDélután a C szekció falazásának folytatása (jelenleg 60 százalék)\n\nA bejárás miatt érdemes a daruzást a délutáni órákra tenni.';
    if (/3\. ?emelet|beton/.test(q)) return 'A 3. emelet betonozása 65 százalékon áll, a felelős Balogh Ferenc. A D szekció elkészült, a beton minősége a próbatestek alapján megfelelő. Holnap az E szekció következik.';
    if (/kik|ki dolgozik|helyszin|letszam/.test(q)) return 'Ma 87 fő dolgozik a helyszínen. A csapatból 7 fő elérhető, 3 fő elfoglalt.\n\nÉpítésvezetők a területen: Fehér István (földalatti garázs), Balogh Ferenc (betonozás, 3. emelet), Kiss Zoltán (homlokzati állvány), Németh Gábor (falazás).';
    if (/szia|hello|udv|jo napot/.test(q)) return 'Szia' + (n ? ', ' + n : '') + '! Kérdezhetsz a mai feladatokról, a projekt állapotáról, a felmerült problémákról vagy a holnapi tervről.';
    return 'Erre a kérdésre a bemutatóban nincs előkészített válasz. Amiben biztosan tudok segíteni: a mai feladatlista, a projekt állapota, a nap problémái, a holnapi terv, a 3. emeleti betonozás és a helyszíni létszám.';
  }

  function report(b) {
    var d = b.data || {}, p = d.project || {}, ms = d.milestones || [], bud = d.budget || {}, risks = d.risks || [], logs = d.recentLogs || [], team = d.team || [];
    var done = ms.filter(function (m) { return m.progress >= 100; }), run = ms.filter(function (m) { return m.progress > 0 && m.progress < 100; }), next = ms.filter(function (m) { return !m.progress; });
    var open = risks.filter(function (r) { return /nyitott|figyel/.test(r.status || ''); }), pct = bud.planned ? Math.round(bud.actual / bud.planned * 100) : 0;
    var over = (bud.items || []).filter(function (i) { return i.actual > i.planned; });
    var head = function (t) { return t.toUpperCase() + '\n' + (p.name || '') + ', ' + (p.location || '') + '\nKészült ' + iso(new Date()) + '\n'; };
    var k = fold(b.reportType);
    if (/penz/.test(k)) return head('Pénzügyi riport') +
      '\nKeret és felhasználás\nTervezett költség ' + ft(bud.planned) + ', eddig felhasznált ' + ft(bud.actual) + ' (' + pct + ' százalék). A készültség ' + (p.progress || 0) + ' százalék, a pénzügyi és a műszaki előrehaladás tehát ' + (Math.abs(pct - (p.progress || 0)) <= 3 ? 'együtt mozog' : 'eltér egymástól') + '.\n' +
      '\nTételek\n' + (bud.items || []).slice(0, 8).map(function (i) { return '  ' + i.category + (i.subcategory ? ' / ' + i.subcategory : '') + '  terv ' + ft(i.planned) + ', tény ' + ft(i.actual); }).join('\n') + '\n' +
      '\nTúllépések\n' + (over.length ? over.map(function (i) { return '  ' + i.category + (i.subcategory ? ' / ' + i.subcategory : '') + '  ' + ft(i.actual - i.planned) + ' többlet'; }).join('\n') : '  Nincs túllépett tétel.') + '\n' +
      '\nTeendő\nA túllépett tételek okát a következő heti megbeszélésen érdemes tételesen átnézni, a lekötött összegeket pedig a hó végi zárás előtt egyeztetni.';
    if (/kock/.test(k)) return head('Kockázati riport') +
      '\nÖsszkép\n' + risks.length + ' nyilvántartott kockázat, ebből ' + open.length + ' nyitott vagy megfigyelés alatt áll.\n' +
      '\nLegfontosabb tételek\n' + open.slice(0, 5).map(function (r, i) { return '  ' + (i + 1) + '. ' + r.title + '\n     valószínűség ' + r.probability + ', hatás ' + r.impact + ', gazdája ' + r.owner + '\n     intézkedés: ' + r.mitigation; }).join('\n') + '\n' +
      '\nJavaslat\nA magas hatású, nyitott tételekhez érdemes határidős intézkedést rendelni, és a heti megbeszélés állandó napirendi pontjává tenni őket.';
    if (/heti/.test(k)) return head('Heti jelentés') +
      '\nA hét munkái\n' + logs.slice(0, 4).map(function (l) { return '  ' + l.date + '  ' + String(l.workDone || l.summary || l.description || '').split(/(?<=[.!?])\s+/)[0]; }).join('\n') + '\n' +
      '\nElőrehaladás\nKészültség ' + (p.progress || 0) + ' százalék. Folyamatban ' + run.length + ' mérföldkő, lezárva ' + done.length + '.\n' + run.slice(0, 5).map(function (m) { return '  ' + m.name + '  ' + m.progress + ' százalék, ' + m.responsible; }).join('\n') + '\n' +
      '\nJövő hét\n' + (next.slice(0, 3).map(function (m) { return '  ' + m.name + ' indítása (' + m.startDate + ')'; }).join('\n') || '  A folyamatban lévő mérföldkövek folytatása.') + '\n' +
      '\nFigyelmet kér\n' + (open.slice(0, 2).map(function (r) { return '  ' + r.title; }).join('\n') || '  Nincs új tétel.');
    return head('Állapotjelentés') +
      '\nÖsszkép\nMegbízó ' + (p.client || '') + '. A projekt készültsége ' + (p.progress || 0) + ' százalék, ' + done.length + ' mérföldkő lezárult a ' + ms.length + ' közül. Projektvezető ' + (p.projectManager || '') + ', a csapat ' + team.length + ' fő.\n' +
      '\nFolyamatban\n' + run.slice(0, 6).map(function (m) { return '  ' + m.name + '  ' + m.progress + ' százalék, felelős ' + m.responsible; }).join('\n') + '\n' +
      '\nKöltség\nA ' + ft(bud.planned) + ' keretből ' + ft(bud.actual) + ' fogyott el (' + pct + ' százalék).' + (over.length ? ' Túllépés ' + over.length + ' tételnél van.' : '') + '\n' +
      '\nKockázatok\n' + (open.slice(0, 3).map(function (r) { return '  ' + r.title + ' (hatás ' + r.impact + ', gazdája ' + r.owner + ')'; }).join('\n') || '  Nincs nyitott kockázat.') + '\n' +
      '\nKövetkező lépések\n' + (next.slice(0, 3).map(function (m) { return '  ' + m.name + ', tervezett kezdés ' + m.startDate; }).join('\n') || '  A folyamatban lévő munkák lezárása.');
  }

  function meeting(b) {
    var d = b.data || {}, acts = d.actionItems || [];
    return 'ÖSSZEFOGLALÓ\n' + (d.title || '') + ', ' + (d.date || '') + '\nRésztvevők: ' + (d.attendees || []).join(', ') + '\n' +
      '\nA megbeszélés lényege\n' + String(d.notes || '').split(/(?<=[.!?])\s+/).slice(0, 3).join(' ') + '\n' +
      '\nNapirend\n' + String(d.agenda || '').split('\n').map(function (l) { return '  ' + l.trim(); }).join('\n') + '\n' +
      '\nTeendők\n' + (acts.map(function (a, i) { return '  ' + (i + 1) + '. ' + a.description + ' (' + a.responsible + ', ' + a.deadline + ')'; }).join('\n') || '  Nem született új teendő.') + '\n' +
      '\nKövetés\n' + acts.filter(function (a) { return a.status === 'nyitott'; }).length + ' teendő nyitott. A legkorábbi határidő ' + (acts.map(function (a) { return a.deadline; }).sort()[0] || 'nincs megadva') + '.';
  }

  function spec(b) {
    var c = b.context || {}, q = String(b.prompt || '').trim(), f = fold(q);
    var std = /ho|szigetel/.test(f) ? 'MSZ EN ISO 6946, MSZ EN 13162' : /beton|vasbeton|alap/.test(f) ? 'MSZ EN 206, MSZ EN 1992-1-1' : /acel/.test(f) ? 'MSZ EN 1993-1-1, MSZ EN 1090-2' : /tuz/.test(f) ? 'MSZ EN 13501-1, 54/2014. (XII. 5.) BM rendelet' : /villam|elektrom/.test(f) ? 'MSZ HD 60364' : /gepesz|klima|szello/.test(f) ? 'MSZ EN 16798-1, MSZ EN 12831-1' : 'MSZ EN 1990, a vonatkozó termékszabványok';
    return 'MŰSZAKI SPECIFIKÁCIÓ (TERVEZET)\n' + (c.projectName || '') + (c.projectType ? ', ' + c.projectType : '') + '\n' +
      '\n1. Tárgy\n' + q + '\n' +
      '\n2. Műszaki követelmények\n  A beépített anyag és szerkezet feleljen meg a kiviteli tervnek és a gyártói alkalmazástechnikai előírásnak.\n  A teljesítménynyilatkozatot és a megfelelőségi igazolást a beépítés előtt át kell adni.\n  A csatlakozó szerkezetekkel való illesztést a kivitelező a munka megkezdése előtt mintafelületen mutatja be.\n' +
      '\n3. Vonatkozó szabványok\n  ' + std + '\n' +
      '\n4. Minőségellenőrzés\n  Átvételi ellenőrzés szállításkor, közbenső ellenőrzés a takarás előtt, záró ellenőrzés jegyzőkönyvvel.\n' +
      '\n5. Kapcsolódó specifikációk a projekten\n  ' + (c.existingSpecs || 'nincs megadva') + NOTE;
  }

  function material(b) {
    var c = b.context || {}, f = fold(b.prompt), rows;
    if (/ho|szigetel|homlokzat/.test(f)) rows = [['Thermolux EPS 100, 20 cm', 'kedvező ár, gyors beépítés', 'lábazatnál nem alkalmazható'], ['PanelTherm PIR 12 cm', 'vékonyabb rétegrend, jobb hővezetési tényező', 'magasabb egységár'], ['Kőzetgyapot lamella 18 cm', 'nem éghető, jó páraáteresztés', 'nagyobb súly, lassabb kivitelezés']];
    else if (/beton|alap|fodem/.test(f)) rows = [['C30/37 XC2 transzportbeton', 'a projekten már minősített keverék', 'téli betonozásnál adalékszer kell'], ['C35/45 XC4 XF1', 'nagyobb tartóssági tartalék', 'magasabb ár, hosszabb utókezelés'], ['Öntömörödő beton C30/37', 'sűrű vasalásnál jobb kitöltés', 'szigorúbb zsaluzati követelmény']];
    else if (/acel|szerkezet/.test(f)) rows = [['S355 J2 melegen hengerelt szelvény', 'általános tartószerkezeti minőség', 'tűzvédő bevonatot igényel'], ['S460 M nagy szilárdságú acél', 'kisebb szelvényméret, kisebb súly', 'hosszabb szállítási idő'], ['Hegesztett I tartó egyedi gyártással', 'a teherhez igazított keresztmetszet', 'gyártási átfutás 6 és 8 hét között']];
    else if (/ablak|nyilas|uveg/.test(f)) rows = [['PolyForm Pro 80 mm műanyag ablak', 'kedvező ár, jó hőszigetelés', 'nagy méretnél merevítés kell'], ['Vitrum FW 60+ függönyfal', 'nagy üvegfelület, egységes homlokzat', 'egyedi gyártás, hosszabb átfutás'], ['Alumer CW 86 rendszer', 'magas légzárás, jó hanggátlás', 'magasabb egységár']];
    else rows = [['A projekten már használt, minősített termék', 'ismert beszállító, nincs új jóváhagyás', 'kisebb mozgástér az árban'], ['Azonos teljesítményű alternatíva másik gyártótól', 'versenyeztethető ár', 'új megfelelőségi igazolás kell'], ['Magasabb kategóriájú megoldás', 'hosszabb élettartam, kisebb fenntartási költség', 'nagyobb beruházási költség']];
    return 'ANYAGJAVASLAT\n' + (c.projectName || '') + '\nKérés: ' + String(b.prompt || '').trim() + '\n\n' +
      rows.map(function (r, i) { return (i + 1) + '. ' + r[0] + '\n   Mellette szól: ' + r[1] + '\n   Mérlegelni kell: ' + r[2]; }).join('\n\n') +
      '\n\nJavaslat\nAz 1. változat illeszkedik leginkább a projekt meglévő anyaglistájához. Rendelés előtt érdemes a szállítási határidőt és a teljesítménynyilatkozatot bekérni.' + NOTE;
  }

  function cost(b) {
    var c = b.context || {}, q = String(b.prompt || ''), m = /([\d\s.,]+)\s*(m2|m²|nm|négyzetméter)/i.exec(q);
    var area = m ? parseFloat(m[1].replace(/[\s.]/g, '').replace(',', '.')) : 0, f = fold(q);
    var unit = /burkol/.test(f) ? 28000 : /fest|glett/.test(f) ? 6500 : /szigetel/.test(f) ? 21000 : /gipszkarton|szarazepit/.test(f) ? 17500 : /beton|vasbeton/.test(f) ? 95000 : /homlokzat|fuggonyfal/.test(f) ? 125000 : 42000;
    var base = area ? area * unit : (Number(c.budget) || 500e6) * 0.02;
    var parts = [['Anyag', .52], ['Munkadíj', .31], ['Gép és eszköz', .07], ['Szervezés, felvonulás', .04], ['Tartalék', .06]];
    return 'KÖLTSÉGBECSLÉS\n' + (c.projectName || '') + '\nKérés: ' + q.trim() + '\n\n' +
      (area ? 'Mennyiség ' + area.toLocaleString('hu-HU') + ' m², becsült egységár ' + unit.toLocaleString('hu-HU') + ' Ft/m².\n\n' : 'A kérésben nem szerepel mennyiség, ezért a becslés a projekt keretéből indul ki.\n\n') +
      parts.map(function (p) { return '  ' + p[0] + '  ' + ft(base * p[1]); }).join('\n') +
      '\n  ' + '-'.repeat(28) + '\n  Összesen  ' + ft(base) + ' (nettó)\n\nA becslés pontossága plusz-mínusz 15 százalék. Ajánlatkérés előtt érdemes a mennyiséget a kiviteli tervből kigyűjteni.' + NOTE;
  }

  function ai(b) {
    if (b.type === 'report') return { content: report(b) };
    if (b.type === 'meeting_summary') return { content: meeting(b) };
    if (b.type === 'spec_drafting') return { response: spec(b) };
    if (b.type === 'material_suggestion') return { response: material(b) };
    if (b.type === 'cost_estimation') return { response: cost(b) };
    return { response: chat(b) };
  }

  /* ================= útválasztás ================= */
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var m = /^(?:https?:\/\/[^/]+)?\/api\/([a-z/_-]+)/i.exec(url);
    if (!m || (/^https?:/.test(url) && url.indexOf(location.origin) !== 0)) return realFetch(input, init);
    var path = m[1], body = init && init.body, b = {};
    if (typeof body === 'string') { try { b = JSON.parse(body); } catch (e) {} }
    if (path === 'transcribe') return transcribe(body);
    if (path === 'process') return wait(2400).then(function () { return json(processTranscript(b)); });
    if (path === 'export/excel') return wait(900).then(function () { return new Response(xlsx(b), { status: 200 }); });
    if (path === 'export/word') return wait(900).then(function () { return new Response(docx(b), { status: 200 }); });
    if (path === 'feedback') return wait(300).then(function () { return json({ ok: true }); });
    if (path === 'ai') return wait(1300 + Math.random() * 900).then(function () { return json(ai(b)); });
    return realFetch(input, init);
  };

  /* ================= Jegyzőkönyv: mintaadat új értekezlethez ================= */
  if (MOD !== 'jegyzokonyv') return;
  var PEOPLE = [
    ['Dr. Kovács István', 'Konstruo Kft.', 'Főépítésvezető', 'kovacs.istvan@konstruo.com'],
    ['Szabó Andrea', 'Konstruo Kft.', 'Projektvezető', 'szabo.andrea@konstruo.com'],
    ['Tóth Balázs', 'Konstruo Kft.', 'Projektmérnök, szerkezetépítés', 'toth.balazs@konstruo.com'],
    ['Horváth László', 'Alfa Építő Kft.', 'Építésvezető, alapozás', 'horvath@alfaepito.hu'],
    ['Kiss Zoltán', 'Béta Szerkezet Kft.', 'Építésvezető, acélszerkezet', 'kiss.z@betaszerkezet.hu']
  ];
  function setVal(el, v) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function byText(sel, re) { return [].slice.call(document.querySelectorAll(sel)).filter(function (e) { return re.test(e.innerText || ''); })[0]; }
  var pill = null, busy = false;
  function addPeople() {
    var i = 0;
    (function one() {
      var ins = document.querySelectorAll('main input'), btn = byText('main button', /Résztvevő hozzáadása/);
      if (i >= PEOPLE.length || ins.length < 4 || !btn) { busy = false; check(); return; }
      PEOPLE[i].forEach(function (v, k) { setVal(ins[k], v); });
      setTimeout(function () { btn.click(); i++; setTimeout(one, 140); }, 60);
    })();
  }
  function addAudio() {
    var card = byText('main h3', /Fájl feltöltés/);
    if (card) card.click();
    setTimeout(function () {
      realFetch('/k/audio/minta-1.m4a').then(function (r) { return r.blob(); }).then(function (bl) {
        var inp = document.querySelector('main input[type="file"]');
        if (!inp) { busy = false; return; }
        var dt = new DataTransfer();
        dt.items.add(new File([bl], 'heti_kooperacio_minta_1.m4a', { type: 'audio/mp4' }));
        inp.files = dt.files;
        inp.dispatchEvent(new Event('change', { bubbles: true }));
        busy = false; check();
      }).catch(function () { busy = false; });
    }, 450);
  }
  function show(label, fn) {
    if (!pill) {
      pill = document.createElement('button');
      pill.type = 'button'; pill.className = 'k-ui k-hint';
      document.body.appendChild(pill);
    }
    if (pill.textContent !== label) pill.textContent = label;
    if (pill.hidden) pill.hidden = false;
    pill.onclick = function () { if (busy) return; busy = true; pill.hidden = true; fn(); };
  }
  function check() {
    if (busy) return;
    var h = document.querySelector('main h2'), t = h ? h.innerText : '', main = document.querySelector('main');
    var txt = main ? main.innerText : '';
    if (/Résztvevők/.test(t) && /Még nincs résztvevő/.test(txt)) show('Minta résztvevők hozzáadása', addPeople);
    else if (/Hangfelvétel/.test(t) && /Élő rögzítés|Húzza ide/.test(txt)) show('Mintafelvétel betöltése', addAudio);
    else if (pill && !pill.hidden) pill.hidden = true;
  }
  var timer = null;
  new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) { var t = ms[i].target; if (!(t.closest ? t : t.parentElement || document.body).closest('.k-ui')) { clearTimeout(timer); timer = setTimeout(check, 180); return; } }
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
})();
