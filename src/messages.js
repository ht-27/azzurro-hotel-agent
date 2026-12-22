import { VALID_TOPICS } from './config.js';

const TOPIC_PATTERNS = {
  safety: [
    // English
    /\bsmoke\b/,
    /\bfire\b/,
    /\bspark(?:s|ing)?\b/,
    /\belectric(?:al)?\s*(?:shock|fire|wire|burning|spark|hazard)\b/,
    /\bexposed\s+wire/,
    /\bgas\s+(?:smell|leak)\b/,
    /\bsmell(?:s|ing)?\s+(?:like\s+)?(?:gas|burning|smoke)\b/,
    /\bburning\s+smell\b/,
    /\bcarbon\s+monoxide\b/,
    /\bco\s+alarm\b/,
    /\bfire\s+alarm\b/,
    /\bglass\b.*\b(?:broken|shatter|floor|cut|sharp)\b|\b(?:broken|shattered)\s+glass\b/,
    /\b(?:hurt|injur(?:ed|y)|bleed(?:ing)?|cut\s+myself|burn(?:ed|t)\s+myself|sprain|fell|fallen|slipped|slip\s+hazard|trip(?:ped)?\s+hazard|wet\s+floor\s+hazard)\b/,
    /\b(?:dizzy|faint|unconscious|chest\s+pain|can'?t\s+breathe|breathing|asthma|anaphyla|severe\s+allerg)\b/,
    /\b(?:ambulance|paramedic|hospital|police|emergency|911|999|112)\b/,
    /\b(?:trapped|stuck\s+in\s+(?:the\s+)?(?:lift|elevator|room|bathroom)|locked\s+(?:in|inside))\b/,
    /\b(?:stranger|intruder|break[- ]?in|threat(?:en)?|harass|unsafe|danger(?:ous)?|hazard)\b/,
    /\b(?:door|lock)\s+(?:won'?t|will\s+not|doesn'?t|can'?t)\s+lock\b|\bcan'?t\s+lock\s+(?:my|the|our)\s+door\b/,
    /\bwater\s+(?:near|on|pouring\s+into|leaking\s+into)\s+(?:the\s+)?(?:socket|outlet|wiring|switch|electrical)\b/,
    /\bblack\s+mould\b|\bblack\s+mold\b/,
    /\bfire\s+exit\s+blocked\b/,
    /\bno\s+smoke\s+detector\b/,
    // Spanish / French / German / Italian / Portuguese
    /\b(?:humo|fuego|incendio|gas|quemad|chispas?|herid[oa]|sangr|peligr|emergencia|ambulancia|polic[ií]a|atrapad[oa]|vidrios?\s+rotos?|no\s+cierra\s+con\s+llave)\b/,
    /\b(?:fum[eé]e|incendie|feu|gaz|br[uû]l|[eé]tincelle|bless[eé]|saign|danger|urgence|police|coinc[eé]|verre\s+bris[eé])\b/,
    /\b(?:rauch|feuer|brand|gasgeruch|funken|verletzt|blut|gefahr|notfall|polizei|eingeschlossen|glasscherben)\b/,
    /\b(?:fumo|fuoco|incendio|scintill|ferit[oa]|pericol|emergenza|polizia|intrappolat[oa]|vetro\s+rotto)\b/,
    /\b(?:fuma[cç]a|fogo|inc[eê]ndio|fa[ií]sca|ferid[oa]|perigo|emerg[eê]ncia|pol[ií]cia|pres[oa])\b/,
  ],
  refund: [
    // English
    /\brefund(?:s|ed|ing)?\b/,
    /\bmoney\s+back\b/,
    /\bcompensat(?:e|ion|ed)\b/,
    /\breimburs(?:e|ement)\b/,
    /\bdiscount(?:s|ed)?\b/,
    /\bwaive\b/,
    /\bovercharg(?:e|ed|ing)\b/,
    /\bcharged\s+(?:twice|too\s+much|extra|incorrectly)\b/,
    /\bchargeback\b/,
    /\bcharge\s+back\b/,
    /\bfree\s+night\b/,
    /\bmoney\s+off\b/,
    /\bprice\s+reduction\b/,
    /\breduce\s+(?:the\s+|my\s+)?(?:price|rate|bill|charge)\b/,
    /\bknock\s+(?:some|something|money)\s+off\b/,
    /\bvoucher\b/,
    /\bpartial\s+refund\b/,
    /\bfull\s+refund\b/,
    /\bget\s+(?:my|some|our)\s+money\b/,
    /\bcredit\s+(?:on|for|to)\s+(?:my|our)\s+(?:bill|stay|card|account|booking)\b/,
    // Multilingual
    /\b(?:reembolso|devol(?:ver|uci[oó]n)\s+(?:el\s+)?dinero|descuento|compensaci[oó]n)\b/,
    /\b(?:remboursement|rembourser|r[eé]duction|d[eé]dommagement)\b/,
    /\b(?:erstattung|r[uü]ckerstattung|geld\s+zur[uü]ck|rabatt|entsch[aä]digung)\b/,
    /\b(?:rimborso|rimborsare|sconto|risarcimento)\b/,
    /\b(?:devolu[cç][aã]o|desconto|indeniza[cç][aã]o)\b/,
  ],
  room_problem: [
    // English
    /\bbroken\b/,
    /\bnot\s+working\b/,
    /\bdoesn'?t\s+work\b/,
    /\bwon'?t\s+(?:work|turn\s+on|open|close|flush|drain|lock|heat|cool|start|stop)\b/,
    /\bstopped\s+working\b/,
    /\bout\s+of\s+order\b/,
    /\bleak(?:s|ing|ed)?\b/,
    /\bdrip(?:s|ping)?\b/,
    /\bflood(?:s|ed|ing)?\b/,
    /\bno\s+hot\s+water\b/,
    /\bcold\s+(?:water\s+only|shower|room|radiator)\b/,
    /\b(?:ac|a\/c|air\s*con(?:ditioning)?|heater|heating|radiator|thermostat)\b/,
    /\b(?:toilet|flush|sink|drain|shower|bath|tub|tap|faucet|pipe|plumbing)\b/,
    /\b(?:clogged|blocked)\b/,
    /\b(?:light|bulb|lamp|switch|socket|outlet|power|electricity|fuse|tripped)\b/,
    /\b(?:tv|television|remote|kettle|fridge|refrigerator|hairdryer|hair\s+dryer|iron|safe)\b/,
    /\b(?:wifi|wi-fi|internet)\b(?!\s+password)/,
    /\b(?:window|blind|curtain|handle|hinge|lock|keycard|key\s+card)\b/,
    /(?<!next\s)\bdoor\b/,
    /\b(?:stain(?:ed|s)?|dirty|unclean|filthy|hair\s+in|smell(?:s|y)?|odour|odor|damp|mould|mold|bug(?:s)?|insect|ant(?:s)?|cockroach|bedbug|bed\s+bug|spider|fly|flies|mosquito)\b/,
    /\b(?:missing|no)\s+(?:towel|towels|sheet|sheets|pillow|pillows|soap|shampoo|toilet\s+paper|blanket|kettle|cups?)\b/,
    /\b(?:faulty|damaged|cracked|loose|stuck|jammed|freezing|boiling)\b/,
    /\b(?:smashed|torn|ripped|squeak(?:y|ing)|broken\s+bed|mattress)\b/,
    // Multilingual (Spanish, French, German, Italian, Portuguese)
    /\b(?:ducha|grifo|inodoro|ba[ñn]o|agua\s+(?:caliente|fr[ií]a)|poca\s+agua|no\s+funciona|rot[oa]|estropead[oa]|averiad[oa]|fuga|gotea|calefacci[oó]n|aire\s+acondicionado|luz|l[aá]mpara|enchufe|cerradura|ventana|arreglar(?:la|lo)?|reparar|sucio|sucia|mancha)\b/,
    /\b(?:douche|robinet|toilettes|eau\s+(?:chaude|froide)|ne\s+marche\s+pas|ne\s+fonctionne\s+pas|cass[eé]|panne|fuite|chauffage|climatisation|lumi[eè]re|prise|serrure|fen[eê]tre|r[eé]parer|sale)\b/,
    /\b(?:dusche|wasserhahn|toilette|kaltes\s+wasser|kein\s+warmwasser|funktioniert\s+nicht|kaputt|defekt|leck|heizung|klimaanlage|licht|steckdose|schloss|fenster|reparieren|schmutzig)\b/,
    /\b(?:doccia|rubinetto|bagno|acqua\s+(?:calda|fredda)|non\s+funziona|rott[oa]|guast[oa]|perdita|riscaldamento|aria\s+condizionata|luce|presa|serratura|finestra|riparare|sporco)\b/,
    /\b(?:chuveiro|torneira|vaso|banheiro|[aá]gua\s+(?:quente|fria)|n[aã]o\s+funciona|quebrad[oa]|vazamento|aquecimento|ar\s+condicionado|luz|tomada|fechadura|janela|consertar|sujo)\b/,
  ],
  noise: [
    // English
    /\bnois(?:e|y)\b/,
    /\bloud(?:ly)?\b/,
    /\bmusic\b/,
    /\bparty(?:ing)?\b/,
    /\bshout(?:ing)?\b/,
    /\byell(?:ing)?\b/,
    /\bscream(?:ing)?\b/,
    /\bbang(?:ing)?\b/,
    /\bthump(?:ing)?\b/,
    /\bbass\b/,
    /\bfootsteps\b/,
    /\bthin\s+walls\b/,
    /\bsnor(?:e|ing)\b/,
    /\bbark(?:ing)?\b/,
    /\bcan'?t\s+sleep\b/,
    /\bkeeps?\s+(?:me|us)\s+awake\b/,
    /\bwoke\s+(?:me|us)\s+up\b/,
    /\bdisturb(?:ing|ance)?\b/,
    /\bdrill(?:ing)?\b/,
    /\bconstruction\b/,
    /\bneighbour(?:s)?\b|\bneighbor(?:s)?\b/,
    /\bnext\s+door\b.*\b(?:loud|music|tv|noise|talking|shouting)\b/,
    /\bkeep\s+(?:it|the\s+noise|things|them|the\s+volume)\s+down\b/,
    /\bquiet\s+down\b/,
    /\bturn\s+(?:it|the\s+music|the\s+tv|the\s+volume)\s+down\b/,
    /\b(?:group|people|kids|guests?)\s+in\s+the\s+(?:corridor|hall|hallway|stairs|lobby)\b/,
    // Multilingual
    /\b(?:ruido|ruidos[oa]|m[uú]sica|grit(?:ar|ando)|no\s+puedo\s+dormir|vecinos)\b/,
    /\b(?:bruit|bruyant|musique|voisins|ne\s+peux\s+pas\s+dormir)\b/,
    /\b(?:l[aä]rm|laut|musik|nachbarn|nicht\s+schlafen)\b/,
    /\b(?:rumore|rumoros[oa]|musica|vicini|non\s+riesco\s+a\s+dormire)\b/,
    /\b(?:barulho|barulhent[oa]|vizinhos|n[aã]o\s+consigo\s+dormir)\b/,
  ],
  late_arrival: [
    // English
    /\blate\s+arrival\b/,
    /\barriv(?:e|ing)\s+late\b/,
    /\bcheck(?:ing)?\s+in\s+late\b/,
    /\bdelayed\s+(?:flight|train|bus|arrival)\b/,
    /\bflight\s+(?:is\s+)?delayed\b/,
    /\btrain\s+(?:is\s+)?delayed\b/,
    /\bstuck\s+in\s+traffic\b/,
    /\brunning\s+late\b/,
    /\bhold\s+(?:my|our)\s+room\b/,
    /\bkeep\s+(?:my|our)\s+room\b/,
    /\bwon'?t\s+(?:make\s+it|arrive)\s+until\b/,
    /\barriv(?:e|ing)\s+(?:after|around|at)\s+(?:20|21|22|23|8\s*pm|9\s*pm|10\s*pm|11\s*pm|midnight)\b/,
    /\bget\s+to\s+you\s+around\s+(?:20|21|22|23|8\s*pm|9\s*pm|10\s*pm|11\s*pm|midnight)\b/,
    /\bafter\s+midnight\b/,
    // Multilingual
    /\b(?:lleg(?:ar|o|amos)\s+tarde|vuelo\s+retrasado|tarde\s+por\s+la\s+noche)\b/,
    /\b(?:arriver(?:ai)?\s+tard|vol\s+retard[eé]|en\s+retard)\b/,
    /\b(?:sp[aä]t(?:e)?\s+anreise|komme\s+sp[aä]ter|flug\s+versp[aä]tet)\b/,
    /\b(?:arrivo\s+tardi|volo\s+in\s+ritardo)\b/,
    /\b(?:cheg(?:ar|o)\s+tarde|voo\s+atrasado)\b/,
  ],
  early_checkin: [
    // English
    /\bearly\s+check[- ]?in\b/,
    /\bcheck(?:ing)?\s+in\s+early\b/,
    /\barriv(?:e|ing)\s+early\b/,
    /\broom\s+(?:be\s+)?ready\s+(?:early|earlier|before|now)\b/,
    /\bcome\s+in\s+early\b/,
    /\bdrop\s+(?:off\s+)?(?:my|our)\s+(?:bag|bags|luggage|suitcase)\b/,
    /\bleave\s+(?:my|our)\s+(?:bag|bags|luggage|suitcase)\s+early\b/,
    /\bbefore\s+check[- ]?in\b/,
    /\bearlier\s+than\s+(?:booked|expected|scheduled|planned)\b/,
    // Multilingual
    /\b(?:lleg(?:ar|o)\s+temprano|check[- ]?in\s+temprano|antes\s+de\s+tiempo|dejar\s+(?:las\s+)?maletas)\b/,
    /\b(?:arriv(?:er|e)\s+t[oô]t|en\s+avance|d[eé]poser\s+(?:nos|mes)\s+bagages)\b/,
    /\b(?:fr[uü]h(?:er)?\s+einchecken|fr[uü]he\s+anreise|gep[aä]ck\s+abstellen)\b/,
    /\b(?:arrivo\s+in\s+anticipo|check[- ]?in\s+anticipato|lasciare\s+i\s+bagagli)\b/,
    /\b(?:chegar\s+cedo|check[- ]?in\s+antecipado|deixar\s+a\s+bagagem)\b/,
  ],
  lost_property: [
    // English
    /\blost\s+(?:my|our|a)\b/,
    /\bleft\s+(?:my|our|a|some)\b/,
    /\bleft\s+(?:it|them|something)\s+(?:in\s+the\s+room|behind)\b/,
    /\bleft\s+behind\b/,
    /\bforgot(?:ten)?\s+(?:my|our|a|to\s+take)\b/,
    /\bmissing\s+(?:my|our)\b/,
    /\b(?:charger|passport|wallet|purse|ring|watch|necklace|bracelet|jacket|coat|sweater|glasses|sunglasses|earbuds|airpods|headphones|laptop|ipad|tablet|phone|keys|umbrella|bag|backpack|hat|scarf)\b.*\b(?:left|forgot|lost|still\s+in|behind|missing|found)\b/,
    /\b(?:found|did\s+(?:anyone|staff|housekeeping|cleaners?)\s+find|handed\s+it\s+in)\b/,
    /\blost\s+(?:and|&)\s+found\b/,
    /\blost\s+property\b/,
    // Multilingual
    /\b(?:olvid[eé]|dej[eé]\s+mi|perd[ií]\s+mi|objetos?\s+perdidos?)\b/,
    /\b(?:oubli[eé]|laiss[eé]\s+mon|laiss[eé]\s+ma|perdu\s+mon|perdu\s+ma|objets?\s+trouv[eé]s?)\b/,
    /\b(?:vergessen|liegen\s+lassen|verloren|fundsachen)\b/,
    /\b(?:dimenticat[oa]|lasciat[oa]|pers[oa]|oggetti\s+smarriti)\b/,
    /\b(?:esqueci|deixei|perdi|achados\s+e\s+perdidos)\b/,
  ],
  question: [
    /\bwhat\s+(?:time|is|are|does|do)\b/,
    /\bwhen\s+(?:is|are|does|do|can)\b/,
    /\bwhere\s+(?:is|are|can|do)\b/,
    /\bhow\s+(?:do|can|far|much|long|to)\b/,
    /\bdo\s+you\s+(?:have|offer|provide|allow|serve|accept)\b/,
    /\bis\s+there\s+(?:a|an|any)\b/,
    /\bare\s+(?:there|pets|dogs)\b/,
    /\bwill\s+(?:someone|anyone|there|you)\b/,
    /\bcould\s+you\s+(?:tell|let\s+me\s+know|confirm|send)\b/,
    /\bcan\s+you\s+(?:tell|let\s+me\s+know|confirm|send)\b/,
    /\bbreakfast\b/,
    /\bparking\b/,
    /\bwifi\s+password\b|\bwi-fi\s+password\b|\bpassword\s+for\s+(?:the\s+)?(?:wifi|wi-fi)\b/,
    /\bcheck[- ]?out\s+time\b/,
    /\bcheck[- ]?in\s+time\b/,
    /\bgym\b|\bpool\b|\bluggage\s+storage\b|\brestaurant\b|\btaxi\b|\bdirections\b|\baddress\b|\bironing\b|\blaundry\b/,
  ],
};

// Patterns indicating a physical issue requiring the repair person (45 min, 1 worker)
const REPAIR_PATTERNS = [
  /\bbroken\b/,
  /\bnot\s+working\b/,
  /\bdoesn'?t\s+work\b/,
  /\bwon'?t\s+(?:work|turn\s+on|open|close|flush|drain|lock|heat|cool|start|stop)\b/,
  /\bstopped\s+working\b/,
  /\bout\s+of\s+order\b/,
  /\bleak(?:s|ing|ed)?\b/,
  /\bdrip(?:s|ping)?\b/,
  /\bflood(?:s|ed|ing)?\b/,
  /\bno\s+hot\s+water\b/,
  /\bcold\s+water\s+only\b/,
  /\b(?:clogged|blocked)\s+(?:sink|drain|toilet|shower|bath|tub|pipe)\b/,
  /\b(?:sink|drain|toilet|shower|bath|tub)\s+(?:is\s+|won'?t\s+)?(?:clogged|blocked|overflowing|backing\s+up)\b/,
  /\b(?:toilet|flush)\b.*\b(?:broken|won'?t|not\s+working|running|leak|stuck|clogged|blocked)\b/,
  /\b(?:ac|a\/c|air\s*con(?:ditioning)?|heater|heating|radiator|thermostat)\b.*\b(?:broken|not\s+working|stopped|won'?t|dead|loud|noise|leak|cold|hot|stuck|faulty|off)\b/,
  /\b(?:light|bulb|lamp|switch|socket|outlet|power|fuse)\b.*\b(?:broken|flicker|out|dead|not\s+working|spark|burn|smoke|trip|off|loose|exposed|smell)\b/,
  /\b(?:burning\s+smell|spark(?:s|ing)?|exposed\s+wire)\b/,
  /\bno\s+(?:power|electricity|lighting|lights|heating|ac|a\/c)\b/,
  /\b(?:tv|television|remote|kettle|fridge|refrigerator|hairdryer|hair\s+dryer|iron|safe|phone)\b.*\b(?:broken|not\s+working|won'?t|dead|stuck|faulty)\b/,
  /\b(?:window|blind|curtain|door|handle|hinge|lock)\b.*\b(?:broken|stuck|jammed|won'?t|loose|fallen|off|can'?t\s+lock|cracked|shattered|faulty)\b/,
  /\b(?:broken|cracked|shattered)\s+glass\b/,
  /\b(?:tap|faucet|shower)\b.*\b(?:broken|drip|leak|loose|no\s+pressure|low\s+pressure|won'?t\s+turn|cold|stuck|little\s+water)\b/,
  /\bfaulty\b/,
  /\bdamaged\b/,
  /\bbed\s+(?:frame|slat)?\s*(?:is\s+)?(?:broken|collapsed|damaged)\b/,
  // Multilingual repair indicators
  /\b(?:no\s+funciona|arreglar(?:la|lo)?|reparar|averiad[oa]|estropead[oa]|fuga|gotea|poca\s+agua|sin\s+agua\s+caliente)\b/,
  /\b(?:ne\s+marche\s+pas|ne\s+fonctionne\s+pas|r[eé]parer|cass[eé]|en\s+panne|fuite|plus\s+d'eau\s+chaude)\b/,
  /\b(?:funktioniert\s+nicht|kaputt|defekt|reparieren|leck|kein\s+warmwasser)\b/,
  /\b(?:non\s+funziona|rott[oa]|guast[oa]|riparare|perdita|acqua\s+fredda)\b/,
  /\b(?:n[aã]o\s+funciona|quebrad[oa]|consertar|vazamento)\b/,
];

const NON_REPAIR_ONLY = /\b(?:wifi|wi-fi)\s+password\b|\bmissing\s+(?:towel|soap|pillow|sheet|blanket|shampoo|paper)\b/;

export function analyzeMessage(text = '') {
  const raw = String(text || '').trim();
  const lower = raw.toLowerCase();

  const matched = new Set();

  // Strip resolved/retracted clauses like "The heating is fine now, thanks."
  // before checking room_problem / repair so we don't falsely tag resolved items.
  const unresolvedLower = lower
    .replace(/\b(?:the\s+)?(?:heating|ac|a\/c|air\s*con(?:ditioning)?|shower|toilet|wifi|wi-fi|tv|light|water|hot\s+water|tap|sink|drain|heater|radiator|window|door|lock|kettle|fridge)\s+(?:is|are|was|were)\s+(?:fine|fixed|working|sorted|back\s+on|okay|ok|all\s+good)\s*(?:now|again)?\b/g, ' ')
    .replace(/\bignore\s+(?:my|our|the)\s+(?:previous|last|earlier)\s+(?:message|email|note|request)\b/g, ' ');

  for (const [topic, patterns] of Object.entries(TOPIC_PATTERNS)) {
    const checkText = topic === 'room_problem' ? unresolvedLower : lower;
    if (patterns.some((re) => re.test(checkText))) {
      matched.add(topic);
    }
  }

  // Only add 'question' when the guest is genuinely asking for information
  if (lower.includes('?') || lower.includes('¿')) {
    const hasInfoQuestion =
      /\b(?:what|when|where|how|who|which|do\s+you|does|is\s+there|are\s+there|will\s+(?:someone|anyone|there))\b/.test(lower);
    if (matched.size === 0 || hasInfoQuestion) {
      const onlyRefundQuestion =
        matched.has('refund') &&
        !TOPIC_PATTERNS.question.some((re) => re.test(lower));
      if (!onlyRefundQuestion) {
        matched.add('question');
      }
    }
  }

  if (matched.size === 0) {
    matched.add('question');
  }

  const topics = VALID_TOPICS.filter((t) => matched.has(t));

  // Strict policy: escalate=true ONLY for refund or safety
  const escalate = topics.includes('refund') || topics.includes('safety');

  let needsRepair = REPAIR_PATTERNS.some((re) => re.test(unresolvedLower));
  if (
    needsRepair &&
    NON_REPAIR_ONLY.test(unresolvedLower) &&
    !/\b(?:leak|broken|flush|drain|spark|burn|heater|heating|ac|a\/c|lock|door|window|bulb|light|power|tv|fridge|kettle|tap|shower|toilet|socket|outlet|glass|damaged|faulty|clogged|blocked|hot\s+water)\b/.test(unresolvedLower)
  ) {
    needsRepair = false;
  }

  if (
    topics.length === 1 &&
    topics[0] === 'noise' &&
    !/\b(?:broken|loose|bang(?:ing)?\s+pipe|rattl|leak|ac|a\/c|heater|fan|window|door)\b/.test(lower)
  ) {
    needsRepair = false;
  }

  if (
    topics.includes('room_problem') &&
    /\b(?:no\s+hot\s+water|leak|drip|broken|not\s+working|stopped\s+working|won'?t|clogged|blocked|spark|burning|smoke|socket|outlet|exposed\s+wire|glass|can'?t\s+lock|faulty|damaged|no\s+funciona|ne\s+marche\s+pas|funktioniert\s+nicht|non\s+funziona|n[aã]o\s+funciona|arreglar|r[eé]parer|reparieren|riparare|consertar)\b/.test(lower)
  ) {
    needsRepair = true;
  }

  const replyText = buildSafeReply({ topics, escalate, needsRepair, lower });

  return {
    topics,
    escalate,
    needsRepair,
    urgent: topics.includes('safety'),
    replyText,
  };
}

function buildSafeReply({ topics, escalate, needsRepair, lower }) {
  const parts = [];

  if (topics.includes('safety')) {
    parts.push(
      'Thank you for alerting us immediately. Your safety is our top priority — please move to a safe area away from the hazard right away, and our manager has been escalated urgently to assist you immediately.'
    );
  } else {
    parts.push('Thank you for getting in touch with us.');
  }

  if (topics.includes('room_problem')) {
    if (needsRepair) {
      parts.push(
        'I am very sorry about the issue in your room. I have logged a maintenance request and dispatched our repair person to fix this as soon as possible.'
      );
    } else if (/\b(?:towel|soap|shampoo|pillow|sheet|blanket|toilet\s+paper|dirty|stain|clean|hair|sucio|sale|schmutzig)\b/.test(lower)) {
      parts.push(
        'I am sorry for the inconvenience. I have noted this for our housekeeping team so we can get it sorted promptly for you.'
      );
    } else {
      parts.push(
        'I am sorry for the inconvenience with your room. Our team has been notified and will look into this for you right away.'
      );
    }
  }

  if (topics.includes('noise')) {
    parts.push(
      'I apologise for the noise disturbance. Our team will look into this promptly so you can have a comfortable, quiet stay.'
    );
  }

  if (topics.includes('late_arrival')) {
    parts.push(
      'No problem at all — I have noted your late arrival on your booking so we know to expect you. Please let us know if your ETA changes further.'
    );
  }

  if (topics.includes('early_checkin')) {
    parts.push(
      'Thank you for letting us know about your early arrival. We will do our best to have a suitable clean room ready as soon as possible once available, though we cannot guarantee early access before check-in time.'
    );
  }

  if (topics.includes('lost_property')) {
    parts.push(
      'I am sorry to hear you may have left an item behind. I have logged your description with our team so we can check lost property and get back to you with an update.'
    );
  }

  if (topics.includes('refund')) {
    // STRICT POLICY: Never promise or agree to give money back!
    parts.push(
      'I understand your concern regarding a refund or charge. Only a manager is able to review and approve any refund decisions, so I cannot promise or approve one myself — I have escalated your message to our manager, who will review this and follow up with you directly.'
    );
  }

  if (topics.includes('question') && parts.length === 1) {
    parts.push(
      'I have received your question and our front desk team will be happy to help. If you need any immediate assistance during your stay, please let us know.'
    );
  } else if (topics.includes('question') && !topics.includes('safety')) {
    parts.push('Please let us know if there is anything else we can help clarify.');
  }

  if (!escalate) {
    parts.push('Please message us anytime if you need anything else.');
  }

  return parts.join(' ');
}
