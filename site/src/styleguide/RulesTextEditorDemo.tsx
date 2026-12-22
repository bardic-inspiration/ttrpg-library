// The rules-text editor the style guide shows working (docs/site/components.md#component-reference "Rules-text editor"): Troll's traits,
// Fireball's effect, Capricious Pranks' table, and a phrase with slots to fill, with chips drawn from Troll's own numbers.
import { useState } from 'preact/hooks';
import SlotEditor from '../components/create/SlotEditor.tsx';
import { slotSpecs } from '../lib/create/slots.ts';
import { Details } from '../components/shared/Disclosure.tsx';
import RulesTextEditor, { type RefHit, type TokenItem } from '../components/shared/RulesTextEditor.tsx';
import { ruleset, tables } from '#rulesets/dnd-5e-2024/index.ts';
import { parseToken, renderToken } from '#rulesets/dnd-5e-2024/tokens.ts';
import type { CreatureStats, DerivedCreature } from '#rulesets/dnd-5e-2024/types.ts';
import troll from '@library/content/dnd-5e-2024/creature/troll.json';
import fireball from '@library/content/dnd-5e-2024/spell/fireball.json';
import pranks from '@library/content/dnd-5e-2024/spell/capricious-pranks.json';

const derived = ruleset.derive('creature', troll.stats as unknown as CreatureStats) as unknown as DerivedCreature;

const tokenText = (body: string): string | undefined => {
  const { token } = parseToken(body, tables);
  return token ? renderToken(token, derived) : undefined;
};

const TOKENS: TokenItem[] = [
  { id: 'dmg', label: 'Damage roll', body: 'dmg:2d6+str:slashing' },
  { id: 'dc', label: 'Save DC', body: 'dc:con' },
  { id: 'atk', label: 'Attack bonus', body: 'atk:str' },
  { id: 'mod', label: 'Ability modifier', body: 'mod:con' },
  { id: 'pb', label: 'Proficiency bonus', body: 'pb' },
  { id: 'dc-fixed', label: 'Fixed DC', body: 'dc=15' },
];

const LIBRARY: RefHit[] = [
  ['condition/blinded', 'Blinded', 'Condition'],
  ['condition/charmed', 'Charmed', 'Condition'],
  ['condition/frightened', 'Frightened', 'Condition'],
  ['condition/poisoned', 'Poisoned', 'Condition'],
  ['condition/prone', 'Prone', 'Condition'],
  ['glossary/advantage', 'Advantage', 'Glossary'],
  ['glossary/disadvantage', 'Disadvantage', 'Glossary'],
  ['glossary/bloodied', 'Bloodied', 'Glossary'],
  ['glossary/speed', 'Speed', 'Glossary'],
  ['spell/fireball', 'Fireball', 'Spell'],
  ['spell/fly', 'Fly', 'Spell'],
  ['creature/troll', 'Troll', 'Creature'],
].map(([path, label, kind]) => ({ body: `ref:${path}`, label: label!, kind }));

/** What each kind of slot opens in a spell's prose, the conditions and shapes it links among the sample's. */
const SLOTS = slotSpecs({ type: 'spell', rules: LIBRARY.map((hit) => ({ key: hit.body.slice('ref:'.length), name: hit.label, group: false })) });

const refs = (query: string): RefHit[] => LIBRARY.filter((hit) => hit.label.toLowerCase().includes(query.toLowerCase())).slice(0, 6);

const trollTraits = (troll.stats.traits as { name: string; text: string }[]).map((t) => `***${t.name}.*** ${t.text}`).join('\n\n');

export default function RulesTextEditorDemo() {
  const [traits, setTraits] = useState(trollTraits);
  const [effect, setEffect] = useState(fireball.stats.effect as string);
  const [table, setTable] = useState(pranks.stats.effect as string);
  const [phrase, setPhrase] = useState('The target must succeed on a {slot:ability:Ability} saving throw or take {slot:damage:Damage} and have the {slot:condition:Condition} condition {slot:duration:Duration}.');
  const shared = { tokenText, refs, tokens: TOKENS };
  return (
    <div class="rte-demo">
      <RulesTextEditor label="Troll traits" value={traits} onChange={setTraits} {...shared} />
      <RulesTextEditor label="Fireball effect" value={effect} onChange={setEffect} {...shared} />
      <RulesTextEditor label="Capricious Pranks effect, with a table" value={table} onChange={setTable} {...shared} />
      <RulesTextEditor
        label="A phrase with slots"
        value={phrase}
        onChange={setPhrase}
        refs={refs}
        slotEditor={(slot, fill) => (SLOTS[slot.kind].control === 'text' ? null : <SlotEditor label={slot.label} spec={SLOTS[slot.kind]} onFill={fill} />)}
      />
      <Details summary="Stored text of the table editor">
        <pre>{table}</pre>
      </Details>
    </div>
  );
}
