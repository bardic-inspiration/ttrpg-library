{
/* ===== Other content types: the same page-as-form, driven by a small spec per type ===== */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cap=s=>s?String(s)[0].toUpperCase()+String(s).slice(1):'';
const title=s=>String(s||'').split(/([ -])/).map((w,i)=>['of','and','or','the'].includes(w)&&i?w:cap(w)).join('');
const sg=n=>(n<0?'−':'+')+Math.abs(n);
const clone=o=>JSON.parse(JSON.stringify(o));
const plus='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>';
const AB=['str','dex','con','int','wis','cha'],ABN={str:'Strength',dex:'Dexterity',con:'Constitution',int:'Intelligence',wis:'Wisdom',cha:'Charisma'};
const SKILLS=['acrobatics','animal-handling','arcana','athletics','deception','history','insight','intimidation','investigation','medicine','nature','perception','performance','persuasion','religion','sleight-of-hand','stealth','survival'];
const DMG=['acid','bludgeoning','cold','fire','force','lightning','necrotic','piercing','poison','psychic','radiant','slashing','thunder'];
const CLASSES=['Barbarian','Bard','Cleric','Druid','Fighter','Monk','Paladin','Ranger','Rogue','Sorcerer','Warlock','Wizard','Fenwarden'];
const SCHOOLS=['abjuration','conjuration','divination','enchantment','evocation','illusion','necromancy','transmutation'];
const SIZES=['tiny','small','medium','large','huge','gargantuan'];
const CTYPES=['aberration','beast','celestial','construct','dragon','elemental','fey','fiend','giant','humanoid','monstrosity','ooze','plant','undead'];
const PROPS=['Ammunition','Finesse','Heavy','Light','Loading','Range','Reach','Thrown','Two-Handed','Versatile'];
const MASTERY=['Cleave','Graze','Nick','Push','Sap','Slow','Topple','Vex'];
const GROUPS=[['simple-melee-weapons','Simple Melee Weapon'],['simple-ranged-weapons','Simple Ranged Weapon'],['martial-melee-weapons','Martial Melee Weapon'],['martial-ranged-weapons','Martial Ranged Weapon'],['light-armor','Light Armor'],['medium-armor','Medium Armor'],['heavy-armor','Heavy Armor'],['shields','Shield'],['artisans-tools','Artisan’s Tools'],['other-tools','Other Tool'],['adventuring-gear','Adventuring Gear'],['mounts-and-other-animals','Mount or Animal'],['tack-harness-and-drawn-vehicles','Tack, Harness or Drawn Vehicle'],['airborne-and-waterborne-vehicles','Airborne or Waterborne Vehicle']];
const groupKind=g=>/weapons$/.test(g)?'weapon':/armor$|^shields$/.test(g)?'armor':/tools$/.test(g)?'tool':g==='mounts-and-other-animals'?'mount':/vehicles$/.test(g)?'vehicle':'gear';
const COIN=['cp','sp','ep','gp','pp'];
const ORD=n=>n+(['th','st','nd','rd'][(n%100-20)%10]||['th','st','nd','rd'][n%100]||'th');
const pbAt=l=>2+Math.floor((l-1)/4);
const FULL=[[2],[3],[4,2],[4,3],[4,3,2],[4,3,3],[4,3,3,1],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2,1],[4,3,3,3,2,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1,1],[4,3,3,3,3,1,1,1,1],[4,3,3,3,3,2,1,1,1],[4,3,3,3,3,2,2,1,1]];
const HALF=[[2],[2],[3],[3],[4,2],[4,2],[4,3],[4,3],[4,3,2],[4,3,2],[4,3,3],[4,3,3],[4,3,3,1],[4,3,3,1],[4,3,3,2],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2]];
const PACT=l=>`${l<2?1:l<11?2:l<17?3:4} × ${ORD(Math.min(5,Math.ceil(l/2)))}`;
const slots=(prog,l)=>prog==='pact'?PACT(l):(prog==='half'?HALF:FULL)[l-1].join(' · ');
const maxSlot=sc=>{if(!sc)return 0;if(sc.progression==='pact')return 5;if(sc.progression==='half')return 5;return 9};
const IXL={level:['Cantrip','Level 1','Level 2','Level 3','Level 4','Level 5','Level 6','Level 7','Level 8','Level 9']};

const TYPES={
  creature:{label:'Creature',plural:'Creatures',c:'#8a1c1c'},
  spell:{label:'Spell',plural:'Spells',c:'#1f5b8f'},
  item:{label:'Magic Item',plural:'Magic Items',c:'#6b3a8a'},
  class:{label:'Class',plural:'Classes',c:'#2e6a4b'},
  subclass:{label:'Subclass',plural:'Subclasses',c:'#8a4317'},
  species:{label:'Species',plural:'Species',c:'#97561b'},
  background:{label:'Background',plural:'Backgrounds',c:'#66651c'},
  feat:{label:'Feat',plural:'Feats',c:'#8a2a5a'},
  condition:{label:'Condition',plural:'Conditions',c:'#3c5a78'},
  equipment:{label:'Equipment',plural:'Equipment',c:'#76591a'}
};
const CHAPTERS=[['Bestiary & magic',['creature','spell','item']],['Character options',['class','subclass','species','background','feat']],['Variant rules',['condition','equipment']]];

/* ---- samples: invented homebrew that uses every field ---- */
const SAMPLES={
spell:{name:'Fenlight Beacon',summary:'A drowned lantern that lures, lights and burns whatever stands in the marsh.',author:'',description:'',
  level:3,school:'conjuration',classes:['Druid','Fenwarden','Warlock','Wizard'],castingTime:{amount:1,unit:'action'},ritual:false,
  range:{kind:'distance',feet:60,area:{shape:'sphere',size:20}},components:{v:true,s:true,m:{text:'a lantern wick soaked in marsh water',costGp:50,consumed:false}},
  duration:{kind:'timed',amount:1,unit:'minute',upTo:true,concentration:true},
  effect:'A ghostly lantern appears at a point you choose within range, filling a 20-foot-radius Sphere with pale green light. Each creature of your choice in the light when it appears makes a Wisdom saving throw. On a failed save, a creature takes 3d6 Radiant damage and has the Charmed condition until the end of its next turn. On a successful save, it takes half as much damage only.\n\nAs a Bonus Action on later turns, you can move the lantern up to 30 feet.',
  higherLevels:'The damage increases by 1d6 for each spell slot level above 3.',cantripUpgrade:'',statBlocks:['Fenlight Wisp']},
item:{name:'Drowned Captain’s Cutlass',summary:'A barnacled blade that never rusts and drags its foes toward the sea.',author:'',description:'',
  category:'weapon',baseItem:{oneOf:['Scimitar','Shortsword']},rarity:'varies',rarityVariants:[{variant:'+1',rarity:'uncommon'},{variant:'+2',rarity:'rare'},{variant:'+3',rarity:'very-rare'}],
  attunement:{required:true,requirement:'by a creature that can breathe water'},
  charges:{max:'3',recharge:'1d3 expended charges daily at dawn',depletion:'If you expend the last charge, roll a d20. On a 1, the blade crumbles into wet sand.'},
  spells:[{spell:'Water Breathing',chargeCost:1},{spell:'Tidal Wave',chargeCost:2,maxChargeCost:3}],saveDc:15,attackBonus:0,cursed:false,
  effect:'You have a bonus to attack and damage rolls made with this magic weapon. The bonus is determined by its rarity.\n\nWhile holding it, you have a Swim Speed equal to your Speed.',
  modifiers:[{kind:'attack-bonus',byVariant:{'+1':1,'+2':2,'+3':3}},{kind:'damage-bonus',byVariant:{'+1':1,'+2':2,'+3':3}}],statBlocks:['Drowned Sailor']},
class:{name:'Fenwarden',summary:'A marsh guardian who carries lanterns of bound spirits and fights with spear and spell.',author:'',description:'',
  primaryAbility:{abilities:['wis','dex'],join:'or'},hitDie:'d10',savingThrows:['str','wis'],
  skills:{choose:2,from:['animal-handling','athletics','nature','perception','stealth','survival']},
  weapons:'Simple and Martial weapons',tools:'Herbalism Kit',armor:'Light and Medium armor and Shields',
  equipment:[{items:[{ref:'Spear'},{ref:'Leather Armor'},{ref:'Herbalism Kit'},{ref:'Explorer’s Pack'},{ref:'Javelin',count:4}],gp:9},{gp:150}],
  multiclass:'To multiclass into Fenwarden, you need a Wisdom score of 13 or higher. You gain training with Light armor and Shields.',
  features:[
    {name:'Spellcasting',levels:[1],text:'You have learned to channel the marsh’s magic through your lanterns. Wisdom is your spellcasting ability.'},
    {name:'Bog Sense',levels:[1],text:'You know the location of any creature within 30 feet of you that is touching water or mud.'},
    {name:'Weapon Mastery',levels:[1],text:'You can use the mastery properties of two kinds of Simple or Martial weapons of your choice.'},
    {name:'Mire Step',levels:[2],text:'Difficult Terrain made of water, mud or plants costs you no extra movement.'},
    {name:'Fenwarden Subclass',levels:[3],text:'You choose a Fenwarden subclass.'},
    {name:'Ability Score Improvement',levels:[4,8,12,16],text:'You gain the Ability Score Improvement feat or another feat of your choice for which you qualify.'},
    {name:'Extra Attack',levels:[5],text:'You can attack twice instead of once whenever you take the Attack action on your turn.'},
    {name:'Lantern Ward',levels:[6],text:'When a creature you can see within 30 feet of you takes damage, you can take a Reaction and expend a Lantern to reduce the damage by 1d10 plus your Wisdom modifier.'},
    {name:'Drowning Grip',levels:[9],text:'When you hit a creature with a weapon, it can’t breathe until the start of your next turn.'},
    {name:'Epic Boon',levels:[19],text:'You gain an Epic Boon feat or another feat of your choice for which you qualify.'},
    {name:'Lord of the Marsh',levels:[20],text:'You regain all expended Lanterns when you roll Initiative.'}],
  subclassLevels:[3,7,11,15],
  columns:[{name:'Lanterns',values:['2','2','3','3','3','4','4','4','4','5','5','5','5','6','6','6','6','7','7','8']},{name:'Fen Rites',values:['—','2','2','2','3','3','3','3','4','4','4','4','5','5','5','5','6','6','6','6']}],
  spellcasting:{ability:'wis',progression:'half',prepared:['2','3','4','5','6','6','7','7','9','9','10','10','11','11','12','12','14','14','15','15']},
  optionLists:[{name:'Fen Rites',text:'At level 2, you learn two Fen Rites of your choice. You learn more as the Fen Rites column shows.',options:[
    {name:'Reed Breath',text:'You can breathe through any hollow plant stem, and you can hold your breath for 1 hour.'},
    {name:'Willow Bind',prerequisite:'Level 5+',text:'When you hit a creature with a weapon, you can expend a Lantern to give it the Restrained condition until the end of its next turn.'},
    {name:'Lantern Feast',cost:'1 Lantern',repeatable:true,text:'You regain Hit Points equal to your Fenwarden level. Each time you take this rite, the healing increases by 1d6.'}]}],
  grants:{start:[{kind:'skills',count:2,from:['animal-handling','athletics','nature','perception','stealth','survival']}],multiclass:[{kind:'skills',count:1,from:['nature','survival']}]},
  training:{start:{weapons:['simple-weapons','martial-weapons'],armor:['light-armor','medium-armor','shields']},multiclass:{armor:['light-armor','shields']}},
  spells:['Fog Cloud','Water Walk']},
subclass:{name:'Lantern Keeper',summary:'A Fenwarden who binds the souls of the drowned into a lantern that fights beside them.',author:'',description:'',
  class:'Fenwarden',tagline:'Guard the Lights of the Lost',text:'Lantern Keepers swear to carry the drowned home. The spirits in their lanterns repay them with light that burns the living.',
  features:[{name:'Lantern Spirit',levels:[3],text:'You bind a spirit to your lantern. It sheds Bright Light in a 20-foot radius and Dim Light for an additional 20 feet.'},
    {name:'Keeper Spells',levels:[3],text:'You always have Faerie Fire and Moonbeam prepared.'},
    {name:'Guiding Glow',levels:[7],text:'Allies in your lantern’s Bright Light have Advantage on Wisdom saving throws.'},
    {name:'Soul Flare',levels:[11],text:'Once per turn, when you hit a creature in your lantern’s light, it takes an extra 1d8 Radiant damage.'},
    {name:'Homecoming',levels:[15],text:'When a creature in your lantern’s light drops to 0 Hit Points, you can expend a Lantern to have it drop to 1 Hit Point instead.'}]},
species:{name:'Fenfolk',summary:'Web-fingered marsh dwellers who can hold their breath for an hour and see through murk.',author:'',description:'',
  creatureType:'humanoid',sizes:[{size:'medium',height:'about 5–6 feet tall'},{size:'small',height:'about 3–4 feet tall'}],speed:30,
  intro:'Fenfolk build their stilt villages where rivers lose themselves in reeds. They trade in eels, peat and stories, and they are rarely surprised by anything that comes out of the water.',
  traits:[{name:'Amphibious',text:'You can breathe air and water, and you have a Swim Speed equal to your Speed.'},
    {name:'Murksight',text:'You have Darkvision with a range of 60 feet, and Heavily Obscured areas of fog or murky water are only Lightly Obscured for you.',modifiers:[{kind:'speed-mode',modes:['swim']}]},
    {name:'Reed Step',text:'Difficult Terrain made of water, mud or plants costs you no extra movement.'},
    {name:'Fen Lore',text:'You gain proficiency in the Nature or Survival skill.',grants:[{kind:'skills',count:1,from:['nature','survival']}]}]},
background:{name:'Lamplighter',summary:'You kept the lamps lit on a river town’s boardwalks, and you know who walks them after dark.',author:'',description:'You walked the boardwalks every dusk with a ladder and a can of oil. You learned which shutters open late, which boats come in without lights, and who pays to keep a lamp dark.',
  abilities:['dex','int','wis'],feat:'Alert',skills:['investigation','perception'],tool:{ref:'Tinker’s Tools'},
  equipment:[{items:[{ref:'Tinker’s Tools'},{ref:'Lamp'},{ref:'Oil',count:5,note:'flasks'},{ref:'Ladder'},{ref:'Traveler’s Clothes'}],gp:12},{gp:50}]},
feat:{name:'Marsh Walker',summary:'You move through bog and reed as if they were open road.',author:'',description:'',
  category:'general',level:4,requires:{abilities:['str','con'],min:13,join:'or'},repeatable:false,
  text:'You have spent long seasons in wetlands, and they no longer slow you down.',
  benefits:[{name:'Ability Score Increase',text:'Increase your Strength or Constitution score by 1, to a maximum of 20.'},
    {name:'Bog Stride',text:'Difficult Terrain made of water, mud or plants costs you no extra movement.'},
    {name:'Hold Breath',text:'You can hold your breath for 30 minutes.'}],
  modifiers:[{kind:'ability-bonus',from:['str','con'],total:1,max:20}],grants:[]},
condition:{name:'Waterlogged',summary:'Soaked through: heavy, slow and hard to set alight.',author:'',description:'',
  effects:[{name:'Heavy',text:'Your Speed is reduced by 10 feet.'},{name:'Sodden',text:'You have Resistance to Fire damage and Vulnerability to Cold damage.'},{name:'Drying Off',text:'The condition ends after you spend 1 hour out of water, or when you take Fire damage.'}]},
equipment:{name:'Boarding Hook',summary:'A long iron hook for pulling enemies, and ships, close.',author:'',description:'',
  group:'martial-melee-weapons',cost:{amount:8,unit:'gp'},weight:4,weightNote:'',
  text:'Sailors swear by the hook for closing the gap between hulls. It doubles as a grappling tool on deck.',
  variants:[{name:'Barbed',cost:{amount:12,unit:'gp'},weight:5,amount:'',storage:''}],
  weapon:{damage:{dice:'1d8',type:'piercing'},properties:['Reach','Versatile'],versatile:'1d10',mastery:'Topple',range:{normal:'',long:''},ammunition:''},
  armor:{ac:14,dex:true,dexMax:2,strength:0,stealthDisadvantage:false},tool:{ability:'dex',utilize:'Pull a rope taut (DC 10), or hook a ledge (DC 15)',craft:['Grappling Hook']},mount:{carryingCapacity:480},
  vehicle:{speedMph:3,crew:4,passengers:10,cargoTons:2,ac:15,hp:100,damageThreshold:10}}
};
const NEAR={spell:['Moonbeam · Level 2','Faerie Fire · Level 1','Spirit Guardians · Level 3'],item:['Trident of Fish Command · Uncommon','Flame Tongue · Rare','Weapon, +1, +2 or +3 · Varies'],class:['Ranger · d10','Druid · d8','Paladin · d10'],subclass:['Circle of the Moon · Druid','Oath of Glory · Paladin'],species:['Triton','Goliath','Halfling'],background:['Guard','Sage','Sailor'],feat:['Mobile · General','Athlete · General'],condition:['Exhaustion','Restrained'],equipment:['Pike · Martial Melee','Glaive · Martial Melee','Grappling Hook · Gear']};
const PROBLEMS={
  spell:[['effect','<b>Effect</b>: 3d6 at level 3 is low for an area spell'],['mat','<b>Material</b>: a cost needs “worth … GP” in the text too']],
  item:[['charges','<b>Charges</b>: say what “expended charges” it regains'],['spells','<b>Tidal Wave</b> is level 3; DC 15 suits a Rare item']],
  class:[['f.features.7','<b>Lantern Ward</b> uses Lanterns before level 2 explains them'],['f.optionLists.0.options.1','<b>Willow Bind</b>: Restrained on any hit may be strong at level 5']],
  subclass:[['f.features.3','<b>Soul Flare</b> overlaps Extra Attack damage at level 11']],
  species:[['f.traits.1','<b>Murksight</b>: Darkvision needs its own trait line']],
  background:[['skills','<b>Investigation</b> and <b>Perception</b> are both taken by Guard']],
  feat:[['f.benefits.0','<b>Ability Score Increase</b> says Strength or Constitution; data matches']],
  condition:[['f.effects.1','<b>Sodden</b>: Resistance and Vulnerability cancel against mixed damage']],
  equipment:[['props','<b>Reach</b> with <b>Versatile</b> is unusual for a one-handed weapon']]
};
const ADD={
  features:()=>({name:'New feature',levels:[1],text:''}),traits:()=>({name:'New trait',text:''}),benefits:()=>({name:'New benefit',text:''}),effects:()=>({name:'New effect',text:''}),
  'spells':()=>({spell:'',chargeCost:1}),rarityVariants:()=>({variant:'',rarity:'rare'}),variants:()=>({name:'',cost:{amount:1,unit:'gp'}}),
  columns:()=>({name:'New column',values:Array(20).fill('')}),optionLists:()=>({name:'New option list',text:'',options:[]}),options:()=>({name:'New option',text:''}),
  modifiers:()=>({kind:'ability-bonus'}),imods:()=>({kind:'attack-bonus',value:1}),grants:()=>({kind:'skills',count:1}),equipment:()=>({gp:10}),items:()=>({ref:''}),statBlocks:()=>''
};

/* ---- state ---- */
let TAB='creature',OPEN='',D=clone(SAMPLES),SLTAB=null;
/* stand-in for the library: the spell list shows every spell whose classes name the class, plus its extra spells */
const LIB=[
 ['Druidcraft',0,'transmutation','Action','30 feet','',['Druid','Fenwarden']],['Shillelagh',0,'transmutation','Bonus Action','Self','M',['Druid','Fenwarden']],['Thorn Whip',0,'transmutation','Action','30 feet','',['Druid']],
 ['Cure Wounds',1,'abjuration','Action','Touch','',['Druid','Fenwarden','Ranger']],['Entangle',1,'conjuration','Action','90 feet','C',['Druid','Fenwarden','Ranger']],['Speak with Animals',1,'divination','Action','Self','R',['Druid','Fenwarden','Ranger']],['Fog Cloud',1,'conjuration','Action','120 feet','C',['Druid','Ranger','Wizard']],['Faerie Fire',1,'evocation','Action','60 feet','C',['Bard','Druid']],['Hunter’s Mark',1,'divination','Bonus Action','90 feet','C',['Ranger']],
 ['Barkskin',2,'transmutation','Bonus Action','Touch','',['Druid','Fenwarden','Ranger']],['Pass without Trace',2,'abjuration','Action','Self','CM',['Druid','Fenwarden','Ranger']],['Spike Growth',2,'transmutation','Action','150 feet','CM',['Druid','Fenwarden','Ranger']],['Moonbeam',2,'evocation','Action','120 feet','CM',['Druid']],['Locate Animals or Plants',2,'divination','Action','Self','RM',['Bard','Druid','Ranger']],
 ['Water Breathing',3,'transmutation','Action','30 feet','RM',['Druid','Fenwarden','Ranger','Sorcerer','Wizard']],['Plant Growth',3,'transmutation','Action','150 feet','',['Bard','Druid','Fenwarden','Ranger']],['Water Walk',3,'transmutation','Action','30 feet','RM',['Cleric','Druid','Ranger','Sorcerer']],['Conjure Animals',3,'conjuration','Action','60 feet','C',['Druid','Ranger']],
 ['Freedom of Movement',4,'abjuration','Action','Touch','M',['Bard','Cleric','Druid','Fenwarden','Ranger']],['Grasping Vine',4,'conjuration','Bonus Action','60 feet','C',['Druid','Fenwarden','Ranger']],['Control Water',4,'transmutation','Action','300 feet','CM',['Cleric','Druid','Wizard']],
 ['Tree Stride',5,'conjuration','Action','Self','C',['Druid','Fenwarden','Ranger']],['Commune with Nature',5,'divination','1 Minute','Self','R',['Druid','Ranger']],
 ['Transport via Plants',6,'conjuration','Action','10 feet','',['Druid']],['Regenerate',7,'transmutation','1 Minute','Touch','M',['Bard','Cleric','Druid']],['Control Weather',8,'transmutation','10 Minutes','Self','CM',['Cleric','Druid','Wizard']],['Shapechange',9,'transmutation','Action','Self','CM',['Druid','Wizard']]
].map(([name,level,school,ct,range,tags,classes])=>({name,level,school,ct,range,tags,classes}));
const TAGN={C:'Concentration',R:'Ritual',M:'Material component'};
const cur=()=>D[TAB];
function ref(p,make=true){const ks=String(p).split('.');let o=cur();for(let i=0;i<ks.length-1;i++){const k=ks[i];if(o[k]==null){if(!make)return [{},ks.at(-1)];o[k]=/^\d+$/.test(ks[i+1])?[]:{}}o=o[k]}return [o,ks.at(-1)]}
const get=p=>{const [o,k]=ref(p,false);return o[k]};
const set=(p,v)=>{const [o,k]=ref(p);if(v===undefined||v===''){if(Array.isArray(o))o[k]='';else delete o[k]}else o[k]=v};
const arr=p=>{const v=get(p);return Array.isArray(v)?v:[]};

/* ---- the atoms: everything printed on the page is one of these ---- */
const W=(p,ph='',x='')=>`<input class="w" data-f="${p}" value="${esc(get(p))}" placeholder="${esc(ph)}" aria-label="${esc(ph||p)}"${x}>`;
const N=(p,lo,hi,st=1,ph='—',x='')=>`<input class="w" data-f="${p}" data-gs="${lo},${hi},${st}" data-num value="${get(p)??''}" placeholder="${ph}" inputmode="numeric" aria-label="${esc(p)}"${x}>`;
const IX=(p,key,x='')=>`<input class="w" data-f="${p}" data-gs="0,${IXL[key].length-1},1" data-ix="${key}" value="${IXL[key][get(p)]??''}" aria-label="${key}"${x}>`;
const opts=(xs,v,f=cap)=>xs.map(x=>{const [val,l]=Array.isArray(x)?x:[x,f(x)];return `<option value="${esc(val)}"${val===v?' selected':''}>${esc(l)}</option>`}).join('');
const SEL=(p,xs,f,lab,cls='w')=>`<select class="${cls}" data-f="${p}" aria-label="${esc(lab||p)}">${opts(xs,get(p),f)}</select>`;
const TOG=(p,l,t='')=>`<button class="save" data-gtog="${p}" aria-pressed="${!!get(p)}"${t?` title="${t}"`:''}>${l}</button>`;
const CYC=(p,vals,labels,t='')=>{const v=get(p)??'',i=Math.max(0,vals.indexOf(v));return `<button class="save" data-gcyc="${p}" data-vals="${vals.join('|')}" aria-pressed="${i>0}" title="${esc(t)}">${labels[i]}</button>`};
const ABCH=(p,max,f=x=>x.toUpperCase())=>`<span class="abchips">${AB.map(a=>`<button class="ab" data-garr="${p}" data-v="${a}" data-max="${max||''}" aria-pressed="${arr(p).includes(a)}" title="${ABN[a]}">${f(a)}</button>`).join('')}</span>`;
const TG=(p,xs,f=cap,max)=>`<div class="toggles">${xs.map(x=>`<button data-garr="${p}" data-v="${esc(x)}" data-max="${max||''}" aria-pressed="${arr(p).includes(x)}">${esc(f(x))}</button>`).join('')}</div>`;
const PROSE=(p,ph,rows=3)=>`<textarea class="prose" data-f="${p}" rows="${rows}" placeholder="${esc(ph)}" aria-label="${esc(ph)}">${esc(get(p))}</textarea>`;
const DONE=(del)=>`<div class="done">${del?`<button class="btn" data-gdel="${del}">Remove</button>`:''}<button class="btn" data-gclose>Done</button></div>`;
const ED=(id,html,del)=>OPEN===id?`<div class="ed">${html}${DONE(del)}</div>`:'';
const LN=(id,printed,ph='none')=>`<span class="line${OPEN===id?' open':''}" data-gline="${id}" tabindex="0">${printed||`<span class="ph">${ph}</span>`}</span>`;
const ROW=(dt,dd,id,ed)=>`<dt>${dt}</dt><dd>${dd}</dd>${id?ED(id,ed()):''}`;
const GH=(l,attr)=>`<button class="ghost" ${attr}>${plus}${l}</button>`;
const REF=s=>`<span class="ref">${esc(s)}</span>`;
const SH=(t,add)=>`<h3 class="sbh">${t}${add?`<button class="ghost" ${add}>${plus}Add</button>`:''}</h3>`;
const ftxt=s=>esc(s).replace(/\n\n/g,'<br><br>');

/* field in an editor card */
function F(p,type,label,o={}){
  let c;
  switch(type){
    case 'text':c=`<input class="in" data-f="${p}" value="${esc(get(p))}" placeholder="${esc(o.ph||'—')}">`;break;
    case 'area':c=`<textarea class="in" rows="${o.rows||3}" data-f="${p}" placeholder="${esc(o.ph||'')}">${esc(get(p))}</textarea>`;break;
    case 'num':c=`<span>${N(p,o.lo??0,o.hi??999,o.st??1)}${o.unit?' '+o.unit:''}</span>`;break;
    case 'list':c=`<input class="in" data-fl="${p}" value="${esc(arr(p).join(', '))}" placeholder="${esc(o.ph||'—')}">`;break;
    case 'nums':c=`<input class="in" data-fl="${p}" data-nums value="${esc(arr(p).join(', '))}" placeholder="${esc(o.ph||'—')}">`;break;
    case 'bool':c=`<span>${TOG(p,o.on||'Yes')}</span>`;break;
    case 'sel':c=SEL(p,o.xs,o.f,label,'in');break;
    case 'abil':c=TG(p,AB,x=>x.toUpperCase(),o.max);break;
    case 'skills':c=TG(p,SKILLS,title,o.max);break;
  }
  return `<label class="f${o.wide||['area','list','skills','abil'].includes(type)?' wide':''}"><span class="label">${label}</span>${c}</label>`;
}

/* ---- rules data: values the site computes with but never prints ---- */
const MODK={
  'ability-bonus':[['abilities','abil','Abilities'],['from','abil','Or one of'],['value','num','Bonus'],['total','num','Points'],['max','num','Up to']],
  'ac-bonus':[['value','num','Bonus'],['while','text','While']],'save-bonus':[['value','num','Bonus'],['while','text','While']],
  'save-proficiency':[['abilities','abil','Saves']],'skill-proficiency':[['skills','skills','Skills'],['expertise','bool','Expertise']],
  'speed-bonus':[['value','num','Feet'],['while','text','While']],'speed-mode':[['modes','list','Modes']],
  'initiative-bonus':[['value','num','Bonus']],'hp-per-level':[['value','num','HP per level']],
  'attack-bonus':[['value','num','Bonus'],['weapon','text','Weapon']],'damage-bonus':[['value','num','Bonus'],['weapon','text','Weapon']],
  'language':[['languages','list','Languages']],'tool-proficiency':[['tools','list','Tools']]
};
const ITEMMODK={'ac-bonus':[['value','num','Bonus']],'save-bonus':[['value','num','Bonus']],'check-bonus':[['value','num','Bonus']],'ability-set':[['ability','sel','Ability'],['value','num','Score']],'attack-bonus':[['value','num','Bonus']],'damage-bonus':[['value','num','Bonus']]};
const GRANTK={'skills':[['count','num','How many'],['from','skills','From']],'expertise':[['count','num','How many']],'tools':[['count','num','How many'],['from','list','From']],'languages':[['count','num','How many']],'feat':[['categories','list','Categories']],'spells':[['count','num','How many'],['from','list','From lists']],'options':[['list','text','Option list']],'choice':[['options','list','Options']]};
function ruleSum(m,spec){
  const f=spec[m.kind]||[];const bits=f.map(([k,t])=>{const v=m[k];if(v==null||v===''||(Array.isArray(v)&&!v.length))return '';
    if(t==='abil')return (k==='from'?'one of ':'')+v.map(x=>x.toUpperCase()).join(k==='from'?', ':' and ');if(t==='skills')return v.map(title).join(', ');if(t==='bool')return v?k:'';if(t==='num')return k==='max'?`up to ${v}`:k==='count'?`${v}`:sg(+v);return Array.isArray(v)?v.join(', '):String(v)}).filter(Boolean);
  if(m.byVariant)bits.push(Object.entries(m.byVariant).map(([k,v])=>`${k}: ${sg(v)}`).join(', '));
  return `<b>${title(m.kind.replace(/-/g,' '))}</b>${bits.length?' '+esc(bits.join(' · ')):''}`;
}
function itemVariants(){const s=cur(),vs=s.rarity==='varies'?(s.rarityVariants||[]).map(v=>v.variant).filter(Boolean):[];return vs.length>1?vs:[]}
const soleRarity=s=>s.rarity==='varies'&&(s.rarityVariants||[]).length===1?s.rarityVariants[0].rarity:null;
function syncItemMods(){const vs=itemVariants();arr('modifiers').forEach(m=>{
  if(vs.length){const old=m.byVariant?Object.values(m.byVariant):[];const b={};vs.forEach((v,i)=>b[v]=old[i]??old[old.length-1]??m.value??1);m.byVariant=b;delete m.value}
  else if(m.byVariant){const v=Object.values(m.byVariant);m.value=m.value??v[0]??1;delete m.byVariant}})}
function RULES(p,spec,label){
  const xs=arr(p);if(spec===ITEMMODK)syncItemMods();const vs=spec===ITEMMODK?itemVariants():[];
  return `<div class="rules"><div class="rules__h">${label}<button class="ghost" data-gadd="${p}" data-tpl="${spec===GRANTK?'grants':spec===ITEMMODK?'imods':'modifiers'}">${plus}Add</button></div>${xs.map((m,i)=>{const id=`r.${p}.${i}`;
    return `<div>${LN(id,ruleSum(m,spec))}${ED(id,`<div class="grid">${F(`${p}.${i}.kind`,'sel','Kind',{xs:Object.keys(spec),f:k=>title(k.replace(/-/g,' ')),wide:true})}${(spec[m.kind]||[]).map(([k,t,l])=>vs.length&&k==='value'?vs.map(v=>F(`${p}.${i}.byVariant.${v}`,'num',`${l} · ${v}`)).join(''):F(`${p}.${i}.${k}`,t,l,t==='sel'?{xs:AB,f:x=>ABN[x]}:{})).join('')}</div>`,`${p}.${i}`)}</div>`}).join('')||'<p class="hint">None</p>'}</div>`;
}

/* ---- a class's spell list ---- */
function libSpells(){const sp=D.spell;const own={name:sp.name||'Untitled spell',level:sp.level,school:sp.school,ct:sp.castingTime?.unit==='bonus-action'?'Bonus Action':title(sp.castingTime?.unit||'action'),range:sp.range?.feet?`${sp.range.feet} feet`:title(sp.range?.kind||''),tags:(sp.duration?.concentration?'C':'')+(sp.ritual?'R':'')+(sp.components?.m?'M':''),classes:sp.classes||[],mine:true};return [...LIB.filter(x=>x.name!==own.name),own]}
function spellList(s,sc){
  const cname=s.name||'Class',extra=s.spells||[],all=libSpells();
  const lv=[...(sc.cantrips?[0]:[]),...Array.from({length:maxSlot(sc)},(_,i)=>i+1)];
  const onList=all.filter(x=>x.classes.includes(cname)||extra.includes(x.name));
  if(SLTAB==null||!lv.includes(SLTAB))SLTAB=lv[0]??1;
  const tabs=lv.map(l=>{const n=onList.filter(x=>x.level===l).length;return `<button class="stab" data-gsltab="${l}" aria-pressed="${l===SLTAB}"><b>${l===0?'C':l}</b><span>${n}</span></button>`}).join('');
  const rows=onList.filter(x=>x.level===SLTAB).sort((a,b)=>a.name.localeCompare(b.name)).map(x=>{const ex=extra.includes(x.name)&&!x.classes.includes(cname);
    return `<tr><td><span class="ref">${esc(x.name)}</span>${ex?` <span class="hint">added</span>`:''}</td><td><span class="sch" title="${title(x.school)}">${x.school[0].toUpperCase()}</span> ${title(x.school)}</td><td>${esc(x.ct)}</td><td>${esc(x.range)}</td><td>${[...x.tags].map(t=>`<span class="tag" title="${TAGN[t]}">${t}</span>`).join('')||'<span class="hint">—</span>'}</td><td class="act">${ex?`<button class="x" data-gdelsp="${esc(x.name)}" aria-label="Remove from the list">×</button>`:''}</td></tr>`}).join('');
  const addable=all.filter(x=>x.level===SLTAB&&!onList.includes(x)).sort((a,b)=>a.name.localeCompare(b.name));
  return `${SH(`${esc(cname)} Spell List`)}<div class="stabs" role="tablist" aria-label="Spell level">${tabs}</div>
  <div class="tablewrap"><table class="prog sl"><thead><tr><th>Spell</th><th>School</th><th>Casting time</th><th>Range</th><th>Tags</th><th></th></tr></thead><tbody>${rows||`<tr><td colspan="6" class="hint">No ${SLTAB===0?'cantrips':`level ${SLTAB} spells`} name ${esc(cname)} yet</td></tr>`}</tbody></table></div>
  ${addable.length?`<select class="addsp" data-gaddsp aria-label="Add a spell to the list"><option value="">+ Add a ${SLTAB===0?'cantrip':`level ${SLTAB} spell`}</option>${addable.map(x=>`<option>${esc(x.name)}</option>`).join('')}</select>`:''}`;
}

/* ---- shared pieces ---- */
function entries(list,o={}){
  const xs=arr(list);
  return xs.map((e,i)=>{const id=`f.${list}.${i}`,on=OPEN===id;
    const head=o.head?o.head(e):esc(e.name);
    return `<div class="entry"><p class="para${on?' open':''}" data-gline="${id}" tabindex="0"><b><i>${head}.</i></b> ${ftxt(e.text)}</p>${on?`<div class="ed"><div class="grid">${F(`${list}.${i}.name`,'text','Name',{wide:!o.extra})}${(o.extra||[]).map(x=>F(`${list}.${i}.${x[0]}`,x[1],x[2],x[3]||{})).join('')}${F(`${list}.${i}.text`,'area','Text',{rows:4})}</div>${o.rules?`<div style="margin-top:10px">${RULES(`${list}.${i}.modifiers`,MODK,'Modifiers')}${RULES(`${list}.${i}.grants`,GRANTK,'Grants')}</div>`:''}${DONE(`${list}.${i}`)}</div>`:''}</div>`}).join('');
}
function startingEquipment(p){
  const xs=arr(p);
  const item=it=>it.ref!==undefined?`${it.count?it.count+' ':''}${REF(it.ref+(it.count?'s':''))}${it.note?` (${esc(it.note)})`:''}`:`<i>${esc(it.text)}</i>`;
  return `<div class="opts">${xs.map((o,i)=>{const id=`eq.${i}`;return `${i?'<div class="or">or</div>':''}<div><div class="label">Option ${'ABCDE'[i]}</div>${LN(id,[...(o.items||[]).map(item),o.gp?`${o.gp} GP`:''].filter(Boolean).join(', '),'empty')}${ED(id,`${(o.items||[]).map((it,j)=>`<div class="erow">${N(`${p}.${i}.items.${j}.count`,2,99,1,'1')}<input class="in" data-f="${p}.${i}.items.${j}.ref" value="${esc(it.ref)}" placeholder="equipment or item"><input class="in" data-f="${p}.${i}.items.${j}.note" value="${esc(it.note)}" placeholder="note" style="max-width:9em"><button class="x" data-gdel="${p}.${i}.items.${j}" aria-label="Remove">×</button></div>`).join('')}${GH('Item',`data-gadd="${p}.${i}.items" data-tpl="items"`)}<div style="margin-top:6px">${N(`${p}.${i}.gp`,0,9999,1)} GP</div>`,xs.length>2?`${p}.${i}`:'')}</div>`}).join('')}</div>${xs.length<5?GH(`Option ${'ABCDE'[xs.length]}`,`data-gadd="${p}" data-tpl="equipment"`):''}`;
}
const statBlocks=()=>{const it=TAB==='item',sp=it?(cur().spells||[]).filter(x=>x.spell):[];
  return `<div class="sblk"><span class="label">Stat blocks</span><div class="refs">${arr('statBlocks').map((b,i)=>`<span class="sbref"><input class="w" data-f="statBlocks.${i}" value="${esc(b)}" placeholder="creature" aria-label="Creature stat block"><span class="hint">creature</span><button class="x" data-gdel="statBlocks.${i}" aria-label="Remove">×</button></span>`).join('')}${sp.map(x=>`<span class="sbref"><button class="fl" data-gline="spells">${esc(x.spell)}</button><span class="hint">spell, linked</span></span>`).join('')}${GH('Creature stat block',`data-gadd="statBlocks" data-tpl="statBlocks"`)}${it?GH('Spell','data-gadd="spells" data-tpl="spells"'):''}</div></div>`};

/* ---- the forms ---- */
const V={
spell(){const s=cur(),c=s.components||{},r=s.range||{},d=s.duration||{},ct=s.castingTime||{};
  const lvl=IX('level','level'),sch=SEL('school',SCHOOLS,cap,'School');
  const rk=r.kind==='distance'?(r.miles?'miles':'feet'):r.kind;
  const ctTimed=['minute','hour'].includes(ct.unit);
  const durTimed=d.kind==='timed';
  return {
  eyebrow:`Spell · ${s.level?`Level ${s.level} ${cap(s.school)}`:`${cap(s.school)} cantrip`}`,
  typeline:`${s.level?`${lvl} ${sch}`:`${sch} ${lvl}`} (${LN('classes',(s.classes||[]).map(REF).join(', '),'classes')})${ED('classes',`<span class="label">Classes</span>${TG('classes',CLASSES,x=>x)}`)}`,
  body:`<dl class="dl spelldl">
    ${ROW('Casting Time',`${ctTimed?N('castingTime.amount',1,99,1)+' ':''}<select class="w" data-gunit aria-label="Casting time">${opts([['action','Action'],['bonus-action','Bonus Action'],['reaction','Reaction'],['minute',ct.amount>1?'minutes':'minute'],['hour',ct.amount>1?'hours':'hour']],ct.unit)}</select>${s.ritual?' or Ritual':''}${ct.unit==='reaction'?`, which you take when ${W('castingTime.trigger','trigger')}`:''}${ct.note?`; ${esc(ct.note)}`:''} ${TOG('ritual','Ritual')} ${GH(OPEN==='ctnote'?'Close':'note','data-gline="ctnote" style="display:inline-flex"')}`,'ctnote',()=>F('castingTime.note','text','Note',{ph:'such as when you finish a Long Rest',wide:true}))}
    ${ROW('Range',`${rk==='feet'?N('range.feet',5,5280,5)+' ':rk==='miles'?N('range.miles',1,999,1)+' ':''}<select class="w" data-grange aria-label="Range">${opts([['self','Self'],['touch','Touch'],['feet','feet'],['miles','miles'],['sight','Sight'],['unlimited','Unlimited'],['special','Special']],rk)}</select>${r.area?` (${N('range.area.size',5,500,5)}-foot ${SEL('range.area.shape',['cone','cube','cylinder','emanation','line','sphere'],cap,'Area shape')})`:''} <button class="save" data-garea aria-pressed="${!!r.area}">Area</button>`)}
    ${ROW('Components',`${['v','s'].map(k=>`<button class="save cmp" data-gtog="components.${k}" aria-pressed="${!!c[k]}">${k.toUpperCase()}</button>`).join('')}<button class="save cmp" data-gm aria-pressed="${!!c.m}">M</button>${c.m?` (${LN('mat',`${esc(c.m.text)}${c.m.costGp?`, worth ${c.m.costGp}+ GP`:''}${c.m.consumed?', which the spell consumes':''}`,'what it needs')})`:''}`,'mat',()=>`<div class="grid">${F('components.m.text','text','Material',{wide:true})}${F('components.m.costGp','num','Worth at least',{unit:'GP',hi:100000})}${F('components.m.consumed','bool','Consumed',{on:'The spell consumes it'})}</div>`)}
    ${ROW('Duration',`${s.duration?.concentration?'Concentration, ':''}${durTimed&&d.upTo?'up to ':''}${durTimed?N('duration.amount',1,999,1)+' ':''}<select class="w" data-gdur aria-label="Duration">${opts([['round',d.amount>1?'rounds':'round'],['minute',d.amount>1?'minutes':'minute'],['hour',d.amount>1?'hours':'hour'],['day',d.amount>1?'days':'day'],['instantaneous','Instantaneous'],['until-dispelled','Until Dispelled'],['until-dispelled-or-triggered','Until Dispelled or Triggered'],['special','Special']],durTimed?d.unit:d.kind)}</select> ${TOG('duration.concentration','Concentration')}${durTimed?' '+TOG('duration.upTo','Up to'):''}`)}
  </dl>
  <div class="body">${PROSE('effect','What the spell does',6)}</div>
  ${s.level?callout('higherLevels','Using a Higher-Level Spell Slot'):callout('cantripUpgrade','Cantrip Upgrade')}
  ${statBlocks()}`,
  map:[['level','Value','First word of the type line: scrub from Cantrip to Level 9, or type'],['school','Value','The type line, from a list'],['classes','Line','The classes in brackets; tap to pick'],['castingTime (amount, unit, trigger)','Value','Casting Time line; the amount shows for minutes and hours, the trigger for a Reaction'],['castingTime.note','Line','“note” on the Casting Time line'],['ritual','Value','Ritual chip; prints “or Ritual”'],['range (kind, feet, miles)','Value','Range line: the unit list holds Self, Touch, Sight and the rest'],['range.area (shape, size)','Value','Area chip on the Range line'],['components.v, .s','Value','V and S chips'],['components.m (text, costGp, consumed)','Line','M chip, then tap the material in brackets'],['duration (kind, amount, unit, upTo, concentration)','Value','Duration line; the unit list holds the other kinds'],['effect','Value','The body text'],['higherLevels or cantripUpgrade','Value','The box under the text; which one follows the level'],['statBlocks','Margin','Creature stat blocks printed with the spell'],['name, summary, description, author','Value + Margin','As on the creature form']]};},

item(){const s=cur(),a=s.attunement||{};const base=['weapon','armor'].includes(s.category);const b=s.baseItem||{};
  const baseTxt=b.any?`Any ${esc(b.any)}${b.except?.length?`, Except ${b.except.map(esc).join(', ')}`:''}`:(b.oneOf||[]).map(REF).join(' or ');
  const ch=s.charges;
  return {
  eyebrow:`Magic item · ${title(s.category.replace('-',' '))} · ${soleRarity(s)?`${title(soleRarity(s).replace('-',' '))} when saved`:s.rarity==='varies'?'Rarity varies':title(s.rarity.replace('-',' '))}`,
  typeline:`${SEL('category',['armor','potion','ring','rod','scroll','staff','wand','weapon','wondrous-item'],x=>title(x.replace('-',' ')),'Category')}${base?` (${LN('base',baseTxt,'base item')})`:''}, ${SEL('rarity',['common','uncommon','rare','very-rare','legendary','artifact','varies'],x=>title(x.replace('-',' ')),'Rarity')}${a.required?` (Requires Attunement ${W('attunement.requirement','by whom')})`:''} ${TOG('attunement.required','Attunement')} ${TOG('cursed','Cursed')}${ED('base',`<div class="grid"><div class="f wide"><span class="label">Base item</span><div class="seg">${[['oneOf','One of these'],['any','Any of a kind']].map(([k,l])=>`<button data-gbase="${k}" aria-pressed="${k==='any'?!!b.any:!b.any}">${l}</button>`).join('')}</div></div>${b.any!==undefined?F('baseItem.any','text','Kind',{ph:'such as Sword, or Medium or Heavy Armor'})+F('baseItem.except','list','Except'):F('baseItem.oneOf','list','Items',{ph:'Scimitar, Shortsword'})}</div>`)}`,
  body:`<dl class="dl">
    ${s.rarity==='varies'?ROW('By variant',LN('rv',(s.rarityVariants||[]).map(v=>`${esc(v.variant)} ${title((v.rarity||'').replace('-',' '))}`).join(', '))+(soleRarity(s)?` <span class="hint">one variant: saved as ${title(soleRarity(s).replace('-',' '))}</span>`:''),'rv',()=>`${(s.rarityVariants||[]).map((v,i)=>`<div class="erow"><input class="in" data-f="rarityVariants.${i}.variant" value="${esc(v.variant)}" placeholder="variant" style="max-width:7em">${SEL(`rarityVariants.${i}.rarity`,['common','uncommon','rare','very-rare','legendary','artifact'],x=>title(x.replace('-',' ')),'Rarity','in')}<button class="x" data-gdel="rarityVariants.${i}">×</button></div>`).join('')}${GH('Variant','data-gadd="rarityVariants" data-tpl="rarityVariants"')}`):''}
    ${ch?ROW('Charges',LN('charges',`${esc(ch.max)}; regains ${esc(ch.recharge||'—')}${ch.depletion?`. ${esc(ch.depletion)}`:''}`),'charges',()=>`<div class="grid">${F('charges.max','text','Charges',{ph:'3, or 1d6 + 1'})}${F('charges.recharge','text','Regains',{wide:true})}${F('charges.depletion','area','When the last is spent',{rows:2})}</div>`):''}
    ${s.spells?.length?ROW('Spells',LN('spells',s.spells.map(x=>`${REF(x.spell||'spell')} (${x.chargeCost}${x.maxChargeCost?`–${x.maxChargeCost}`:''} charge${x.chargeCost>1||x.maxChargeCost?'s':''})`).join(', ')+`${s.saveDc?`; save DC ${s.saveDc}`:''}${s.attackBonus?`, ${sg(s.attackBonus)} to hit`:''}`),'spells',()=>`${s.spells.map((x,i)=>`<div class="erow"><input class="in" data-f="spells.${i}.spell" value="${esc(x.spell)}" placeholder="spell"><span>${N(`spells.${i}.chargeCost`,0,20,1)}–${N(`spells.${i}.maxChargeCost`,0,20,1)} charges</span><button class="x" data-gdel="spells.${i}">×</button></div>`).join('')}${GH('Spell','data-gadd="spells" data-tpl="spells"')}<div class="grid" style="margin-top:8px">${F('saveDc','num','Save DC',{lo:0,hi:30})}${F('attackBonus','num','Attack bonus',{lo:0,hi:20})}</div>`):''}
  </dl>
  <div class="ghosts">${!ch?GH('Charges','data-gset="charges" data-v=\'{"max":"3","recharge":"1d3 daily at dawn"}\''):''}${!s.spells?.length?GH('Spells','data-gadd="spells" data-tpl="spells"'):''}</div>
  <div class="body">${PROSE('effect','What the item does',6)}</div>${statBlocks()}`,
  rules:RULES('modifiers',ITEMMODK,'Modifiers'),
  map:[['category','Value','First word of the type line'],['baseItem (oneOf, any, except)','Line','In brackets for a weapon or armor'],['rarity','Value','The type line'],['rarityVariants','Line','“By variant” when rarity varies; with one variant, the item is saved with that rarity'],['attunement.required, .requirement','Value','Attunement chip; the “by whom” words'],['cursed','Value','Cursed chip'],['charges (max, recharge, depletion)','Line','Charges line, or + Charges'],['spells, saveDc, attackBonus','Line','Spells line, or + Spells'],['effect','Value','The body text'],['modifiers','Margin','Rules data, beside the sheet; one value, or one per variant when rarity varies'],['statBlocks','Margin','Creature stat blocks printed inside the item; spells show here as links to their pages, from spells']]};},

class(){const s=cur(),sc=s.spellcasting,feats=arr('features');
  const fAt=l=>feats.map((f,i)=>[f,i]).filter(([f])=>(f.levels||[]).includes(l));
  const cols=arr('columns');
  const rows=Array.from({length:20},(_,k)=>{const l=k+1;const fs=fAt(l);const sub=(s.subclassLevels||[]).includes(l)&&!fs.some(([f])=>/subclass/i.test(f.name));
    return `<tr><td class="lv">${l}</td><td>${sg(pbAt(l))}</td><td class="fe">${[...fs.map(([f,i])=>`<button class="fl" data-gline="f.features.${i}">${esc(f.name)}</button>`),sub?'<i class="hint">Subclass feature</i>':''].filter(Boolean).join(', ')||'—'}</td>${cols.map((c,ci)=>`<td><input class="cell" data-f="columns.${ci}.values.${k}" value="${esc(c.values[k])}" aria-label="${esc(c.name)} at level ${l}"></td>`).join('')}${sc?`${sc.cantrips?`<td><input class="cell" data-f="spellcasting.cantrips.${k}" value="${esc(sc.cantrips[k])}" aria-label="Cantrips at level ${l}"></td>`:''}<td><input class="cell" data-f="spellcasting.prepared.${k}" value="${esc(sc.prepared?.[k])}" aria-label="Prepared spells at level ${l}"></td><td class="der">${slots(sc.progression,l)}</td>`:''}</tr>`}).join('');
  return {
  eyebrow:`Class · ${s.hitDie} hit die`,
  typeline:'',
  body:`<div class="strip">
    <div><span class="label">Primary ability</span>${ABCH('primaryAbility.abilities')}<div class="sub">${(s.primaryAbility?.abilities||[]).length>1?CYC('primaryAbility.join',['or','and'],['either one','both'],'Click to switch'):''}</div></div>
    <div><span class="label">Saving throws</span>${ABCH('savingThrows',2)}</div>
    <div><span class="label">Hit die</span>${CYC('hitDie',['d6','d8','d10','d12'],['d6','d8','d10','d12'],'Click to cycle').replace('class="save"','class="save die"')}</div>
    <div class="wide2"><span class="label">Training</span><div class="tr">Armor: ${W('armor','none')}</div><div class="tr">Weapons: ${W('weapons','none')}</div><div class="tr">Tools: ${W('tools','none')}</div></div>
    <div class="wide2"><span class="label">Skills · choose ${N('skills.choose',1,18,1)}</span>${LN('skills',(s.skills?.from||[]).map(title).join(', '),'pick skills')}</div>
  </div>${ED('skills',`<span class="label">Choose from</span>${TG('skills.from',SKILLS,title)}`)}
  ${SH('Progression')}
  <div class="spellrow">${sc?`Spellcasting: ${SEL('spellcasting.ability',AB,x=>ABN[x],'Spellcasting ability')} · ${CYC('spellcasting.progression',['full','half','pact'],['full caster','half caster','pact magic'],'Click to cycle').replace('aria-pressed="false"','aria-pressed="true"')} ${sc.cantrips?'':GH('Cantrips column','data-gset="spellcasting.cantrips" data-v=\'["2","2","2","3","3","3","3","3","3","4","4","4","4","4","4","4","4","4","4","4"]\'')} <button class="ghost" data-gset="spellcasting" data-v="null">Remove</button>`:GH('Spellcasting','data-gset="spellcasting" data-v=\'{"ability":"int","progression":"full","prepared":["4","5","6","7","9","10","11","12","14","15","16","16","17","17","18","18","19","20","21","22"]}\'')}</div>
  <div class="tablewrap"><table class="prog"><thead><tr><th>Level</th><th>PB</th><th>Features</th>${cols.map((c,ci)=>`<th><input class="cell head" data-f="columns.${ci}.name" value="${esc(c.name)}" aria-label="Column name"><button class="x" data-gdel="columns.${ci}" aria-label="Remove column">×</button></th>`).join('')}${sc?`${sc.cantrips?'<th>Cantrips</th>':''}<th>Prepared</th><th>Spell slots</th>`:''}<th class="addc">${GH('Column','data-gadd="columns" data-tpl="columns"')}</th></tr></thead><tbody>${rows}</tbody></table></div>
  ${SH('Features','data-gadd="features" data-tpl="features"')}
  ${entries('features',{head:f=>`Level ${(f.levels||[]).join(', ')}: ${esc(f.name)}`,extra:[['levels','nums','Levels',{ph:'4, 8, 12'}]],rules:true})}
  ${SH('Subclass features')}<div class="track" role="group" aria-label="Levels with subclass features">${Array.from({length:20},(_,k)=>{const l=k+1,on=(s.subclassLevels||[]).includes(l),cf=fAt(l).length>0;return `<button class="tcell${cf?' cf':''}" data-gsub="${l}" aria-pressed="${on}" title="Level ${l}${on?': subclass feature':''}">${l}</button>`}).join('')}</div>
  ${arr('optionLists').map((ol,oi)=>`${`<h3 class="sbh"><input class="w sbhin" data-f="optionLists.${oi}.name" value="${esc(ol.name)}" aria-label="Option list name"><button class="ghost" data-gadd="optionLists.${oi}.options" data-tpl="options">${plus}Add</button></h3>`}${PROSE(`optionLists.${oi}.text`,'How the character picks these',2)}<div style="margin-top:8px">${entries(`optionLists.${oi}.options`,{head:o=>`${esc(o.name)}${o.prerequisite?` <span class="pre">(Prerequisite: ${esc(o.prerequisite)})</span>`:''}${o.cost?` <span class="pre">(Cost: ${esc(o.cost)})</span>`:''}${o.repeatable?' <span class="pre">(Repeatable)</span>':''}`,extra:[['prerequisite','text','Prerequisite'],['cost','text','Cost'],['repeatable','bool','Repeatable',{on:'Repeatable'}]]})}</div>`).join('')}
  <div class="ghosts">${GH('Option list, such as invocations','data-gadd="optionLists" data-tpl="optionLists"')}</div>
  ${SH('Starting equipment')}${startingEquipment('equipment')}
  ${sc?spellList(s,sc):''}
  ${SH('Multiclassing')}${PROSE('multiclass','What a character needs and gains to multiclass into it',2)}`,
  rules:RULES('grants.start',GRANTK,'Grants as a starting class')+RULES('grants.multiclass',GRANTK,'Grants when multiclassing')+trainingRules(),
  map:[['primaryAbility (abilities, join)','Value','Ability chips; “either one” or “both” when two are picked'],['savingThrows','Value','Ability chips, two at most'],['hitDie','Value','Click to cycle'],['armor, weapons, tools','Value','Training cell'],['skills.choose, .from','Value + Line','“choose N” scrubs; tap the list to pick'],['features (name, levels, text, modifiers, grants)','Entry','Features; their names fill the table'],['columns (name, values)','Value','Table columns: edit the heading and cells; + Column'],['spellcasting (ability, progression, cantrips, prepared)','Value','Above the table; slots are worked out from the progression'],['subclassLevels','Value','Subclass features track: click a level'],['optionLists (name, text, options)','Entry','One section each; + Option list'],['class options (prerequisite, cost, repeatable, text)','Entry','Each option’s editor'],['equipment','Line','Option A, B…; tap one to edit'],['spells','Value','Spell list: spells whose classes name it show by themselves; the rest are added per level tab'],['multiclass','Value','Body text'],['grants, training','Margin','Rules data']]};},

subclass(){const s=cur();return {
  eyebrow:`Subclass · ${esc(s.class)}`,
  typeline:`${SEL('class',CLASSES,x=>x,'Class')} subclass`,
  body:`<p class="tagline">${W('tagline','tagline')}</p><div class="body" style="margin-top:14px">${PROSE('text','What these characters are like',3)}</div>
  ${SH('Features','data-gadd="features" data-tpl="features"')}
  ${entries('features',{head:f=>`Level ${(f.levels||[]).join(', ')}: ${esc(f.name)}`,extra:[['levels','nums','Levels',{ph:'3'}]],rules:true})}`,
  map:[['class','Value','The type line, from a list'],['tagline','Value','The line under the name’s type line'],['text','Value','Body text'],['features','Entry','Features, with their levels and rules data']]};},

species(){const s=cur(),z=s.sizes||[];return {
  eyebrow:'Species',typeline:'',
  body:`<div class="strip">
    <div><span class="label">Creature type</span>${SEL('creatureType',CTYPES,cap,'Creature type')}</div>
    <div class="wide2"><span class="label">Size</span>${z.map((x,i)=>`${i?' or ':''}${SEL(`sizes.${i}.size`,SIZES,cap,'Size')} (${W(`sizes.${i}.height`,'how tall')})${i?` <button class="x" data-gdel="sizes.${i}" aria-label="Remove">×</button>`:''}`).join('')}${z.length<2?' '+GH('or','data-gadd="sizes" data-tpl="size" style="display:inline-flex"'):''}</div>
    <div><span class="label">Speed</span>${N('speed',0,120,5)} feet</div>
  </div>
  <div class="body" style="margin-top:16px">${PROSE('intro','Who they are and where they live',3)}</div>
  ${SH(`${esc(s.name||'Species')} Traits`,'data-gadd="traits" data-tpl="traits"')}
  <p class="hint" style="margin-bottom:6px">As a ${esc(s.name||'member of this species')}, you have these special traits.</p>
  ${entries('traits',{rules:true})}`,
  map:[['creatureType','Value','From a list'],['sizes (size, height)','Value','Size cell; “or” adds a second'],['speed','Value','Scrub'],['intro','Value','Body text'],['traits (name, text, modifiers, grants)','Entry','Traits, with rules data in each editor']]};},

background(){const s=cur(),t=s.tool||{};return {
  eyebrow:'Background',typeline:'',
  body:`<div class="strip">
    <div><span class="label">Ability scores</span>${ABCH('abilities',3,x=>x.toUpperCase())}</div>
    <div><span class="label">Feat</span>${W('feat','feat')}</div>
    <div><span class="label">Skill proficiencies</span>${LN('skills',(s.skills||[]).map(title).join(', '),'pick two')}</div>
    <div class="wide2"><span class="label">Tool proficiency</span>${t.choose?'Choose one kind of ':''}${W('tool.ref','tool')}${t.note?` (${esc(t.note)})`:''} ${TOG('tool.choose','Choose one kind')}</div>
  </div>${ED('skills',`<span class="label">Two skills</span>${TG('skills',SKILLS,title,2)}`)}
  ${SH('Equipment')}${startingEquipment('equipment')}
  ${SH('Description')}${PROSE('description','The character’s life before adventuring',4)}`,
  map:[['abilities','Value','Ability chips, three at most'],['feat','Value','A library ref'],['skills','Line','Tap to pick two'],['tool (ref, note, choose)','Value','Tool cell; “Choose one kind” chip'],['equipment','Line','Option A, B…'],['description','Value','Body text']]};},

feat(){const s=cur(),q=s.requires;const pre=[s.level?`Level ${N('level',1,20,1)}+`:'',q?`${LN('req',(q.abilities||[]).map(a=>ABN[a]).join(q.join==='and'?' and ':' or ')||'ability','ability')} ${N('requires.min',1,30,1)}+`:'',s.prerequisite!==undefined?W('prerequisite','other prerequisite'):''].filter(Boolean);
  return {
  eyebrow:`Feat · ${title(s.category.replace('-',' '))}`,
  typeline:`${SEL('category',['origin','general','fighting-style','epic-boon'],x=>title(x.replace('-',' ')),'Category')} Feat${pre.length?` (Prerequisite: ${pre.join(', ')})`:''} ${TOG('repeatable','Repeatable')}${ED('req',`<span class="label">Abilities</span>${TG('requires.abilities',AB,x=>ABN[x])}<div style="margin-top:6px">${CYC('requires.join',['or','and'],['any one','all of them'])}</div>`)}
  <div class="ghosts" style="font-style:normal">${!s.level?GH('Level','data-gset="level" data-v="4"'):''}${!q?GH('Ability score','data-gset="requires" data-v=\'{"abilities":["str"],"min":13,"join":"or"}\''):''}${s.prerequisite===undefined?GH('Other prerequisite','data-gset="prerequisite" data-v=\'"Spellcasting or Pact Magic feature"\''):''}</div>`,
  body:`<div class="body" style="margin-top:14px">${PROSE('text','What the feat is about (optional)',2)}</div>
  ${SH('Benefits','data-gadd="benefits" data-tpl="benefits"')}
  <p class="hint" style="margin-bottom:6px">You gain the following benefits.</p>
  ${entries('benefits')}`,
  rules:RULES('modifiers',MODK,'Modifiers')+RULES('grants',GRANTK,'Grants'),
  map:[['category','Value','The type line, from a list'],['level','Value','Prerequisite: Level N+'],['requires (abilities, min, join)','Line + Value','Prerequisite: tap the abilities; scrub the score'],['prerequisite','Value','Any other prerequisite text'],['repeatable','Value','Repeatable chip'],['text','Value','Body text'],['benefits','Entry','Benefits'],['modifiers, grants','Margin','Rules data']]};},

condition(){return {
  eyebrow:'Condition',typeline:'',
  body:`${SH('While you have this condition','data-gadd="effects" data-tpl="effects"')}${entries('effects')}
  ${SH('Description')}${PROSE('description','Anything else about it (optional)',2)}`,
  map:[['effects (name, text)','Entry','One entry each'],['description','Value','Body text']]};},

equipment(){const s=cur(),k=groupKind(s.group),w=s.weapon||{},a=s.armor||{},t=s.tool||{},v=s.vehicle||{};
  const G=GROUPS.find(g=>g[0]===s.group);
  let kind='';
  if(k==='weapon')kind=`${ROW('Damage',`${W('weapon.damage.dice','1d8')} ${SEL('weapon.damage.type',DMG,cap,'Damage type')}`)}
    ${ROW('Properties',LN('props',(w.properties||[]).map(p=>`${REF(p)}${p==='Versatile'&&w.versatile?` (${esc(w.versatile)})`:''}${(p==='Thrown'||p==='Ammunition')&&w.range?.normal?` (Range ${w.range.normal}/${w.range.long})`:''}${p==='Ammunition'&&w.ammunition?`, ${esc(w.ammunition)}`:''}`).join(', '),'none'),'props',()=>`${TG('weapon.properties',PROPS,x=>x)}<div class="grid" style="margin-top:8px">${(w.properties||[]).includes('Versatile')?F('weapon.versatile','text','Versatile damage'):''}${(w.properties||[]).some(p=>p==='Thrown'||p==='Ammunition')?F('weapon.range.normal','num','Range',{unit:'ft.',hi:1000,st:5})+F('weapon.range.long','num','Long range',{unit:'ft.',hi:2000,st:5}):''}${(w.properties||[]).includes('Ammunition')?F('weapon.ammunition','text','Ammunition'):''}</div>`)}
    ${ROW('Mastery',SEL('weapon.mastery',['',...MASTERY],x=>x||'none','Mastery'))}`;
  if(k==='armor')kind=`${ROW('Armor Class',`${s.group==='shields'?'+':''}${N('armor.ac',1,30,1)}${a.dex?` + Dex modifier${a.dexMax?` (max ${N('armor.dexMax',1,10,1)})`:''}`:''} ${s.group!=='shields'?TOG('armor.dex','+ Dex'):''}${a.dex?` <button class="save" data-gtog="armor.dexMax" data-num="2" aria-pressed="${!!a.dexMax}">Max</button>`:''}`)}
    ${ROW('Strength',`${N('armor.strength',0,30,1)}`)}
    ${ROW('Stealth',`${a.stealthDisadvantage?'Disadvantage ':''}${TOG('armor.stealthDisadvantage','Disadvantage')}`)}`;
  if(k==='tool')kind=`${ROW('Ability',SEL('tool.ability',AB,x=>ABN[x],'Ability'))}${ROW('Utilize',W('tool.utilize','what you can do, with DCs'))}${ROW('Craft',LN('craft',(t.craft||[]).map(REF).join(', '),'nothing'),'craft',()=>F('tool.craft','list','Craft',{ph:'equipment you can make'}))}`;
  if(k==='mount')kind=ROW('Carrying capacity',`${N('mount.carryingCapacity',0,9999,10)} lb.`);
  if(k==='vehicle')kind=`${ROW('Speed',`${N('vehicle.speedMph',0,99,1)} mph`)}${ROW('Crew',`${N('vehicle.crew',0,999,1)} · Passengers ${N('vehicle.passengers',0,999,1)} · Cargo ${N('vehicle.cargoTons',0,999,1)} tons`)}${ROW('AC · HP',`${N('vehicle.ac',0,30,1)} · ${N('vehicle.hp',0,9999,1)} (damage threshold ${N('vehicle.damageThreshold',0,99,1)})`)}`;
  const va=arr('variants');
  return {
  eyebrow:`Equipment · ${G?G[1]:''}`,
  typeline:SEL('group',GROUPS,null,'Group'),
  body:`<dl class="dl">
    ${ROW('Cost',`${N('cost.amount',0,99999,1)} ${SEL('cost.unit',COIN,x=>x.toUpperCase(),'Coin')}`)}
    ${ROW('Weight',`${N('weight',0,9999,1)} lb.${s.weightNote?` (${esc(s.weightNote)})`:''} ${GH(OPEN==='wn'?'Close':'note','data-gline="wn" style="display:inline-flex"')}`,'wn',()=>F('weightNote','text','Weight note',{ph:'such as full',wide:true}))}
    ${kind}
  </dl>
  <div class="body" style="margin-top:14px">${PROSE('text','What it is and how it’s used',3)}</div>
  ${va.length?`${SH('Variants','data-gadd="variants" data-tpl="variants"')}<div class="tablewrap"><table class="prog var"><thead><tr><th>Name</th><th>Cost</th><th>Weight</th><th>Amount</th><th>Storage</th><th></th></tr></thead><tbody>${va.map((x,i)=>`<tr><td><input class="cell" data-f="variants.${i}.name" value="${esc(x.name)}" placeholder="name" style="text-align:left"></td><td>${N(`variants.${i}.cost.amount`,0,99999,1)} ${SEL(`variants.${i}.cost.unit`,COIN,x=>x.toUpperCase(),'Coin')}</td><td>${N(`variants.${i}.weight`,0,999,1)} lb.</td><td><input class="cell" data-f="variants.${i}.amount" value="${esc(x.amount)}" placeholder="—"></td><td><input class="cell" data-f="variants.${i}.storage" value="${esc(x.storage)}" placeholder="—"></td><td><button class="x" data-gdel="variants.${i}" aria-label="Remove">×</button></td></tr>`).join('')}</tbody></table></div>`:`<div class="ghosts">${GH('Variants','data-gadd="variants" data-tpl="variants"')}</div>`}`,
  map:[['group','Value','The type line; it decides which lines follow'],['cost (amount, unit)','Value','Cost line'],['weight, weightNote','Value','Weight line; “note”'],['weapon (damage, properties, versatile, range, ammunition, mastery)','Value + Line','Shown for weapons'],['armor (ac, dex, dexMax, strength, stealthDisadvantage)','Value','Shown for armor and shields'],['tool (ability, utilize, craft)','Value + Line','Shown for tools'],['mount.carryingCapacity','Value','Shown for mounts'],['vehicle (speedMph, crew, passengers, cargoTons, ac, hp, damageThreshold)','Value','Shown for vehicles'],['variants','Value','Table; + Variants'],['text','Value','Body text']]};}
};
const callout=(p,label)=>{const v=get(p);return v||OPEN===p?`<div class="callout"><span class="label">${label}</span>${PROSE(p,label,2)}</div>`:`<div class="ghosts">${GH(label,`data-gopen="${p}"`)}</div>`};
function trainingRules(){const T=cur().training||{};const row=(k,l)=>{const t=T[k]||{};const id=`tr.${k}`;
  return `<div>${LN(id,`<b>${l}</b> ${[...(t.weapons||[]).map(x=>title(x.replace('-',' '))),...(t.armor||[]).map(x=>title(x.replace('-',' ')))].join(', ')||'none'}`)}${ED(id,`<span class="label">Weapons</span>${TG(`training.${k}.weapons`,['simple-weapons','martial-weapons'],x=>title(x.replace('-',' ')))}<span class="label">Armor</span>${TG(`training.${k}.armor`,['light-armor','medium-armor','heavy-armor','shields'],x=>title(x.replace('-',' ')))}`)}</div>`};
  return `<div class="rules"><div class="rules__h">Training</div>${row('start','Starting')}${row('multiclass','Multiclass')}</div>`}

/* ---- render ---- */
const KEYS=['f','fl'];
function render(){
  const T=TYPES[TAB];
  $$('[data-tab]').forEach(b=>b.setAttribute('aria-current',b.dataset.tab===TAB?'page':'false'));
  $('#crumbType').textContent=T.plural;$('#crumbNew').textContent=`Create ${T.label.toLowerCase()}`;
  const isC=TAB==='creature';$('#v-creature').hidden=!isC;$('#gview').hidden=isC;
  document.title=`${T.label} form prototype`;
  if(isC)return;
  const s=cur(),v=V[TAB]();
  const a=document.activeElement,k=a&&$('#gview').contains(a)?KEYS.find(x=>a.dataset[x]!==undefined):null;
  const key=k&&a.dataset[k],val=a?.value,ss=a?.selectionStart,se=a?.selectionEnd;
  $('#gview').style.setProperty('--accent',T.c);
  $('#gsheet').innerHTML=`<div class="eyebrow">${v.eyebrow}</div>
    <input class="name" data-f="name" value="${esc(s.name)}" placeholder="Name your ${T.label.toLowerCase()}" aria-label="Name">
    ${v.typeline?`<div class="typeline">${v.typeline}</div>`:''}
    <input class="w sum" data-f="summary" value="${esc(s.summary)}" placeholder="One line on what it is" aria-label="Summary">
    <div class="tools"><button class="btn btn--ink">Save</button><button class="btn" data-gjump="gproblems">Problems <span class="badge">${(PROBLEMS[TAB]||[]).length}</span></button><button class="btn" aria-label="Undo">↶</button><button class="btn" aria-label="Redo">↷</button><button class="btn">More</button></div>
    <div class="gbody">${v.body}</div>
    <details class="map"><summary>Where every ${T.label.toLowerCase()} field lives</summary><div style="overflow-x:auto"><table class="maptable"><thead><tr><th>Field</th><th>Pattern</th><th>Where</th></tr></thead><tbody>${v.map.map(([f,p,w])=>`<tr><td>${f}</td><td><span class="pat">${p}</span></td><td>${w}</td></tr>`).join('')}</tbody></table></div></details>`;
  $('#gaside').innerHTML=`<section id="gproblems"><h4 class="label">Problems</h4><ul>${(PROBLEMS[TAB]||[]).map(([id,t])=>`<li><button data-ggoto="${id}">${t}</button></li>`).join('')}</ul></section>
    <section><h4 class="label">Entry</h4><div class="hint" style="display:grid;gap:8px"><label>Author <input class="w" data-f="author" value="${esc(s.author)}" placeholder="your name" style="color:var(--ink)"></label>${GH('Art','style="padding:0"')}${GH('Variant rules it uses','style="padding:0"')}</div></section>
    ${v.rules?`<section><h4 class="label">Rules data</h4>${v.rules}</section>`:''}
    <section><h4 class="label">Nearest in the library</h4><ul>${(NEAR[TAB]||[]).map(n=>`<li>${esc(n)} <span style="color:var(--muted)">· Compare</span></li>`).join('')}</ul></section>`;
  if(key!=null){const n=$(`#gview [data-${k}="${window.CSS?.escape?CSS.escape(key):key}"]`);if(n){if(n.tagName!=='SELECT')n.value=val;n.focus({preventScroll:true});try{n.setSelectionRange(ss,se)}catch{}}}
  if(!window.CSS?.supports?.('field-sizing','content'))$$('#gview input.w').forEach(e=>e.size=Math.max(2,(e.value||e.placeholder||'').length+1));
}

/* ---- scrubbing, same feel as the creature form ---- */
let scrub=null;
function step(el,delta){
  const [lo,hi,st]=el.dataset.gs.split(',').map(Number);const p=el.dataset.f;
  if(el.dataset.ix){const v=Math.max(lo,Math.min(hi,(get(p)||0)+delta));set(p,v);el.value=IXL[el.dataset.ix][v];return}
  let v=parseInt(String(el.value).replace('−','-'));if(isNaN(v))v=lo;else v+=delta*st;v=Math.max(lo,Math.min(hi,v));set(p,v);el.value=v;
}
document.addEventListener('pointerdown',e=>{const el=e.target.closest?.('#gview [data-gs]');if(!el||(e.pointerType==='mouse'&&e.button))return;if(e.pointerType==='touch'&&document.activeElement!==el)return;scrub={el,y:e.clientY,moved:false,acc:0,id:e.pointerId,f:el.dataset.f}});
document.addEventListener('pointermove',e=>{const s=scrub;if(!s)return;const dy=s.y-e.clientY;
  if(!s.moved){if(Math.abs(dy)<5)return;s.moved=true;document.body.classList.add('scrubbing');try{s.el.setPointerCapture(s.id)}catch{};if(e.pointerType!=='touch')s.el.blur()}
  e.preventDefault();const n=Math.trunc(dy/8);if(n!==s.acc){const el=$(`#gview [data-f="${s.f}"]`)||s.el;step(el,n-s.acc);s.acc=n;render()}},{passive:false});
const endS=()=>{if(scrub){document.body.classList.remove('scrubbing');scrub=null}};
document.addEventListener('pointerup',endS);document.addEventListener('pointercancel',endS);
document.addEventListener('keydown',e=>{const el=e.target;if(!el.closest?.('#gview'))return;
  if(el.dataset.gs&&(e.key==='ArrowUp'||e.key==='ArrowDown')){e.preventDefault();step(el,(e.key==='ArrowUp'?1:-1)*(e.shiftKey?5:1));render();return}
  if(e.key==='Enter'&&el.dataset.gline){el.click()}
  if(e.key==='Escape'&&OPEN){OPEN='';render()}});

/* ---- typing ---- */
document.addEventListener('input',e=>{const el=e.target;if(!el.closest?.('#gview'))return;const d=el.dataset;
  if(d.ix){const L=IXL[d.ix],t=el.value.trim().toLowerCase();let i=L.findIndex(x=>x.toLowerCase()===t);if(i<0&&/^\d+$/.test(t))i=+t;if(i<0&&t==='c')i=0;if(i<0||i>=L.length)return;set(d.f,i)}
  else if(d.f!==undefined){if(el.dataset.num!==undefined){const t=el.value.trim();if(t===''){set(d.f,undefined)}else{const n=parseInt(t.replace('−','-'));if(isNaN(n))return;set(d.f,n)}}else set(d.f,el.value)}
  else if(d.fl!==undefined){let xs=el.value.split(',').map(x=>x.trim()).filter(Boolean);if(d.nums!==undefined)xs=xs.map(Number).filter(n=>!isNaN(n));set(d.fl,xs)}
  else if(d.grange!==undefined){const v=el.value,r=cur().range||(cur().range={});const area=r.area;cur().range=['feet','miles'].includes(v)?{kind:'distance',[v]:v==='feet'?30:1}:{kind:v};if(area)cur().range.area=area}
  else if(d.gunit!==undefined){const c=cur().castingTime;c.unit=el.value;if(['minute','hour'].includes(el.value))c.amount??=1;else delete c.amount;if(el.value!=='reaction')delete c.trigger}
  else if(d.gdur!==undefined){const du=cur().duration,v=el.value;if(['round','minute','hour','day'].includes(v)){du.kind='timed';du.unit=v;du.amount??=1}else{du.kind=v;delete du.unit;delete du.amount;delete du.upTo}}
  else return;
  if(el.classList.contains('prose'))return;
  render()});
document.addEventListener('change',e=>{if(!e.target.closest?.('#gview'))return;if(e.target.matches('[data-gaddsp]')){const v=e.target.value;if(v){const c=cur();c.spells=[...(c.spells||[]),v]}render();return}if(e.target.matches('select'))render()});
document.addEventListener('focusout',e=>{if(e.target.closest?.('#gview')&&e.target.matches('input.w'))setTimeout(()=>{if(!$('#gview').contains(document.activeElement))render()},0)});

/* ---- clicks ---- */
document.addEventListener('click',e=>{
  const t=e.target.closest('button,[data-gline],[data-tab]');if(!t)return;const d=t.dataset;
  if(d.tab){TAB=d.tab;OPEN='';render();if(TAB==='creature')window.__creature?.render();window.scrollTo({top:0});return}
  if(!t.closest('#gview'))return;
  if(d.gclose!==undefined){OPEN='';render();return}
  if(d.gjump){$('#'+d.gjump)?.scrollIntoView({block:'start'});return}
  if(d.ggoto){OPEN=d.ggoto;render();const el=$(`#gview [data-gline="${d.ggoto}"]`)||$(`#gview [data-f="${d.ggoto}"]`);el?.scrollIntoView({block:'center'});el?.focus();return}
  if(d.gopen){OPEN=d.gopen;render();$(`#gview [data-f="${d.gopen}"]`)?.focus();return}
  if(d.gtog){const v=get(d.gtog);set(d.gtog,d.num?(v?undefined:+d.num):(v?undefined:true));if(/^components\.[vs]$/.test(d.gtog)&&!get(d.gtog))set(d.gtog,undefined)}
  else if(d.gbool){set(d.gbool,get(d.gbool)?undefined:true)}
  else if(d.gcyc){const vs=d.vals.split('|');const i=vs.indexOf(String(get(d.gcyc)??''));const n=vs[(i+1)%vs.length];set(d.gcyc,n===''?undefined:n)}
  else if(d.garr){const [o,k]=ref(d.garr);const xs=Array.isArray(o[k])?o[k]:(o[k]=[]);const i=xs.indexOf(d.v);if(i>=0)xs.splice(i,1);else{xs.push(d.v);const m=+d.max;if(m&&xs.length>m)xs.shift()}}
  else if(d.gm!==undefined){const c=cur().components;if(c.m)delete c.m;else{c.m={text:''};OPEN='mat'}}
  else if(d.garea!==undefined){const r=cur().range;if(r.area)delete r.area;else r.area={shape:'sphere',size:20}}
  else if(d.gbase){cur().baseItem=d.gbase==='any'?{any:''}:{oneOf:[]}}
  else if(d.gset){const v=JSON.parse(d.v);set(d.gset,v===null?undefined:v)}
  else if(d.gsub){const l=+d.gsub,c=cur();const xs=(c.subclassLevels||[]).filter(x=>x!==l);if(xs.length===(c.subclassLevels||[]).length)xs.push(l);c.subclassLevels=xs.sort((a,b)=>a-b)}
  else if(d.gsltab){SLTAB=+d.gsltab}
  else if(d.gdelsp){const c=cur();c.spells=(c.spells||[]).filter(x=>x!==d.gdelsp)}
  else if(d.gdel){const ks=d.gdel.split('.'),i=+ks.pop();const xs=get(ks.join('.'));if(Array.isArray(xs))xs.splice(i,1);OPEN=''}
  else if(d.gadd){const tpl=d.tpl==='size'?{size:'small',height:''}:ADD[d.tpl]();const [o,k]=ref(d.gadd);if(!Array.isArray(o[k]))o[k]=[];o[k].push(tpl);const i=o[k].length-1;
    if(['features','traits','benefits','effects'].includes(d.tpl)||d.tpl==='options')OPEN=`f.${d.gadd}.${i}`;
    else if(d.tpl==='modifiers'||d.tpl==='grants')OPEN=`r.${d.gadd}.${i}`;
    else if(d.tpl==='rarityVariants')OPEN='rv';else if(d.tpl==='spells')OPEN='spells';else if(d.tpl==='equipment')OPEN=`eq.${i}`}
  else if(d.gline!==undefined){if(e.target.closest('.ed'))return;OPEN=OPEN===d.gline?'':d.gline;render();
    if(OPEN.startsWith('f.')){const el=$(`#gview p[data-gline="${OPEN}"]`);if(el&&t.classList.contains('fl'))el.scrollIntoView({block:'center'})}return}
  else return;
  render()});

/* ---- hot reload: keep the state of every form ---- */
window.__forms={start(data){if(data?.g)D=Object.assign(clone(SAMPLES),data.g);if(data?.tab&&TYPES[data.tab])TAB=data.tab;render()},snap:()=>({g:D,tab:TAB})};
$('#types').innerHTML=CHAPTERS.map(([ch,ts])=>`<div class="grp"><span>${ch}</span>${ts.map(t=>`<button data-tab="${t}" style="--c:${TYPES[t].c}"><i class="dot"></i>${TYPES[t].label}</button>`).join('')}</div>`).join('');
}
