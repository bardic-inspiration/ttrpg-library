// The equipment create form's sheet (docs/site/create.md#the-equipment-form).
import type { Ability, Cost, CostUnit, EquipmentStats, Ref } from '#rulesets/dnd-5e-2024/types.ts';
import Button from '#site/components/shared/Button.tsx';
import DataTable from '#site/components/shared/DataTable.tsx';
import Facts from '#site/components/shared/Facts.tsx';
import { ABILITIES, ToggleChip } from '#site/components/create/page/Chips.tsx';
import DiceField from '#site/components/create/page/DiceField.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import EditableLine from '#site/components/create/page/EditableLine.tsx';
import { Field, Fields, Optional, RemoveButton } from '#site/components/create/page/Field.tsx';
import GhostAdd from '#site/components/create/page/GhostAdd.tsx';
import ListPick from '#site/components/create/page/ListPick.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import SuggestText from '#site/components/create/page/SuggestText.tsx';
import StatBlock from '#site/components/templates/parts/StatBlock.tsx';
import '#site/components/templates/parts/statblock.css';
import { numberText, propertyDetail } from '#site/rulesets/dnd-5e-2024/lib/equipment.ts';
import { EQUIPMENT_LEAF_GROUPS, blankEquipment, changeGroup } from './equipment.ts';
import type { PageProps } from './types.ts';

type Weapon = NonNullable<EquipmentStats['weapon']>;
type Armor = NonNullable<EquipmentStats['armor']>;
type Tool = NonNullable<EquipmentStats['tool']>;
type Mount = NonNullable<EquipmentStats['mount']>;
type Vehicle = NonNullable<EquipmentStats['vehicle']>;
type Variant = NonNullable<EquipmentStats['variants']>[number];

const COST_UNITS: readonly { value: CostUnit; label: string }[] = [
  { value: 'cp', label: 'CP' },
  { value: 'sp', label: 'SP' },
  { value: 'ep', label: 'EP' },
  { value: 'gp', label: 'GP' },
  { value: 'pp', label: 'PP' },
];

const DAMAGE_TYPES: readonly { value: string; label: string }[] = [
  { value: 'acid', label: 'Acid' },
  { value: 'bludgeoning', label: 'Bludgeoning' },
  { value: 'cold', label: 'Cold' },
  { value: 'fire', label: 'Fire' },
  { value: 'force', label: 'Force' },
  { value: 'lightning', label: 'Lightning' },
  { value: 'necrotic', label: 'Necrotic' },
  { value: 'piercing', label: 'Piercing' },
  { value: 'poison', label: 'Poison' },
  { value: 'psychic', label: 'Psychic' },
  { value: 'radiant', label: 'Radiant' },
  { value: 'slashing', label: 'Slashing' },
  { value: 'thunder', label: 'Thunder' },
];

const WEAPON_PROPERTIES: readonly { id: string; label: string }[] = [
  { id: 'ammunition', label: 'Ammunition' },
  { id: 'finesse', label: 'Finesse' },
  { id: 'heavy', label: 'Heavy' },
  { id: 'light', label: 'Light' },
  { id: 'loading', label: 'Loading' },
  { id: 'range', label: 'Range' },
  { id: 'reach', label: 'Reach' },
  { id: 'thrown', label: 'Thrown' },
  { id: 'two-handed', label: 'Two-Handed' },
  { id: 'versatile', label: 'Versatile' },
];

const PROPERTY_LABELS = new Map(WEAPON_PROPERTIES.map((p) => [p.id, p.label]));

const MASTERY_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'mastery-property/cleave', label: 'Cleave' },
  { value: 'mastery-property/graze', label: 'Graze' },
  { value: 'mastery-property/nick', label: 'Nick' },
  { value: 'mastery-property/push', label: 'Push' },
  { value: 'mastery-property/sap', label: 'Sap' },
  { value: 'mastery-property/slow', label: 'Slow' },
  { value: 'mastery-property/topple', label: 'Topple' },
  { value: 'mastery-property/vex', label: 'Vex' },
];

/** The SRD's ammunition, as a weapon names one piece of it, and what each comes in. */
const AMMUNITION = ['Arrow', 'Bolt', 'Bullet', 'Needle'];
const STORAGE = ['Quiver', 'Case', 'Pouch'];

const ABILITY_OPTIONS = ABILITIES.map((a) => ({ value: a.id, label: a.name }));

function propertiesSummary(weapon: Weapon): string {
  const props = weapon.properties ?? [];
  if (props.length === 0) return '—';
  return props
    .map((p) => {
      const id = p.ref.slice(p.ref.indexOf('/') + 1);
      const label = PROPERTY_LABELS.get(id) ?? id;
      const detail = propertyDetail(weapon, p);
      return detail ? `${label} (${detail})` : label;
    })
    .join(', ');
}

/** A price: how many, and of which coin. */
function CostField({ label, path, unitPath, cost, onChange }: { label: string; path: string; unitPath?: string; cost: Cost; onChange: (cost: Cost) => void }) {
  return (
    <span class="page-inline-group">
      <Scrub label={label} path={path} value={cost.amount} min={1} onChange={(amount) => onChange({ ...cost, amount })} />
      <ListPick label={`${label} unit`} {...(unitPath && { path: unitPath })} value={cost.unit} options={COST_UNITS} onChange={(unit) => onChange({ ...cost, unit: unit as CostUnit })} />
    </span>
  );
}

/** `value` without `keys`. */
const without = <T extends object>(value: T, ...keys: (keyof T)[]): T => {
  const next = { ...value };
  for (const key of keys) delete next[key];
  return next;
};

export default function EquipmentSheet({ draft, onChange }: PageProps) {
  const stats = (draft.stats ?? blankEquipment()) as EquipmentStats;
  const setStats = (next: EquipmentStats) => onChange({ ...draft, stats: next });
  const patch = (next: Partial<EquipmentStats>) => setStats({ ...stats, ...next });

  const hasVariants = stats.variants !== undefined;
  const isShield = stats.group === 'shields';

  // --- Weapon helpers -------------------------------------------------------------------------
  const updateWeapon = (next: Weapon) => patch({ weapon: next });

  const hasProperty = (weapon: Weapon, id: string): boolean =>
    (weapon.properties ?? []).some((p) => p.ref === `weapon-property/${id}`);

  const toggleProperty = (weapon: Weapon, id: string, pressed: boolean) => {
    const ref = `weapon-property/${id}`;
    const current = weapon.properties ?? [];
    const nextProps: Ref[] = pressed
      ? current.some((p) => p.ref === ref)
        ? current
        : [...current, { ref }]
      : current.filter((p) => p.ref !== ref);

    const next: Weapon = {
      ...weapon,
      ...(nextProps.length > 0 ? { properties: nextProps } : {}),
    };
    if (nextProps.length === 0) delete next.properties;

    const hasAmmo = nextProps.some((p) => p.ref === 'weapon-property/ammunition');
    const hasThrown = nextProps.some((p) => p.ref === 'weapon-property/thrown');
    const hasVersatile = nextProps.some((p) => p.ref === 'weapon-property/versatile');

    if ((hasAmmo || hasThrown) && !next.range) {
      next.range = hasAmmo ? { normal: 80, long: 320 } : { normal: 20, long: 60 };
    } else if (!hasAmmo && !hasThrown) {
      delete next.range;
    }

    if (hasAmmo && !next.ammunition) {
      next.ammunition = 'Arrow';
    } else if (!hasAmmo) {
      delete next.ammunition;
    }

    if (hasVersatile && !next.versatile) {
      next.versatile = '1d8';
    } else if (!hasVersatile) {
      delete next.versatile;
    }

    updateWeapon(next);
  };

  // --- Armor helpers --------------------------------------------------------------------------
  const updateArmor = (next: Armor) => patch({ armor: next });

  // --- Tool helpers ---------------------------------------------------------------------------
  const updateTool = (next: Tool) => patch({ tool: next });

  // --- Mount helpers --------------------------------------------------------------------------
  const updateMount = (next: Mount) => patch({ mount: next });

  // --- Vehicle helpers ------------------------------------------------------------------------
  const updateVehicle = (next: Vehicle) => patch({ vehicle: next });

  // --- Variants helpers -----------------------------------------------------------------------
  const startVariants = () => {
    const next: EquipmentStats = {
      ...stats,
      variants: [
        { name: '', cost: { amount: 1, unit: 'gp' } },
        { name: '', cost: { amount: 1, unit: 'gp' } },
      ],
    };
    delete next.cost;
    delete next.weight;
    delete next.weightNote;
    setStats(next);
  };

  const clearVariants = () => {
    const next: EquipmentStats = { ...stats, cost: { amount: 1, unit: 'gp' } };
    delete next.variants;
    setStats(next);
  };

  const updateVariant = (index: number, nextVariant: Variant) => {
    const variants = (stats.variants ?? []).slice();
    variants[index] = nextVariant;
    patch({ variants });
  };

  const addVariant = () => {
    patch({ variants: [...(stats.variants ?? []), { name: '', cost: { amount: 1, unit: 'gp' } }] });
  };

  const removeVariant = (index: number) => {
    const variants = (stats.variants ?? []).filter((_, i) => i !== index);
    if (variants.length === 0) {
      clearVariants();
    } else {
      patch({ variants });
    }
  };

  const cost: Cost = stats.cost ?? { amount: 1, unit: 'gp' };

  return (
    <StatBlock name={`${draft.name || 'Equipment'} equipment`} type="equipment">
      <header class="statblock-header">
        <h2 class="statblock-header__name">
          <EditText
            label="Name"
            path="name"
            value={draft.name}
            placeholder="Equipment name"
            onChange={(name) => onChange({ ...draft, name: name ?? '' })}
          />
        </h2>
        <div class="statblock-header__subtitle">
          <ListPick
            label="Group"
            path="group"
            value={stats.group}
            options={EQUIPMENT_LEAF_GROUPS.map((g) => ({ value: g.id, label: g.name }))}
            onChange={(nextGroup) => setStats(changeGroup(stats, nextGroup))}
          />
        </div>
      </header>

      <div class="statblock-section">
        <EditText
          prose
          label="Rules text"
          path="text"
          value={stats.text}
          onChange={(text) => {
            const next: EquipmentStats = { ...stats };
            if (text === undefined) delete next.text;
            else next.text = text;
            setStats(next);
          }}
        />
      </div>

      {hasVariants ? (
        <div class="statblock-section" data-control-path="variants">
          <h3 class="statblock-section__title">Variants</h3>
          <DataTable
            layout="static"
            columns={[
              { key: 'name', label: 'Variant' },
              { key: 'amount', label: 'Amount' },
              { key: 'storage', label: 'Storage' },
              { key: 'weight', label: 'Weight (lb.)' },
              { key: 'cost', label: 'Cost' },
              { key: 'remove', label: <span class="visually-hidden">Remove</span> },
            ]}
            rows={(stats.variants ?? []).map((v, i) => ({
              key: String(i),
              attrs: { 'data-control-path': `variants.${i}` },
              cells: {
                name: (
                  <EditText
                    label={`Variant ${i + 1} name`}
                    path={`variants.${i}.name`}
                    value={v.name}
                    placeholder="Variant name"
                    onChange={(name) => updateVariant(i, { ...v, name: name ?? '' })}
                  />
                ),
                amount: (
                  <Optional label="Amount" present={v.amount !== undefined} onAdd={() => updateVariant(i, { ...v, amount: 20 })} onRemove={() => updateVariant(i, without(v, 'amount'))}>
                    <Scrub label={`Variant ${i + 1} amount`} path={`variants.${i}.amount`} value={v.amount ?? 1} min={1} onChange={(amount) => updateVariant(i, { ...v, amount })} />
                  </Optional>
                ),
                storage: (
                  <SuggestText
                    label={`Variant ${i + 1} storage`}
                    path={`variants.${i}.storage`}
                    value={v.storage}
                    options={STORAGE}
                    placeholder="none"
                    onChange={(storage) => updateVariant(i, storage === undefined ? without(v, 'storage') : { ...v, storage })}
                  />
                ),
                weight: (
                  <Optional label="Weight" present={v.weight !== undefined} onAdd={() => updateVariant(i, { ...v, weight: 1 })} onRemove={() => updateVariant(i, without(v, 'weight'))}>
                    <Scrub label={`Variant ${i + 1} weight`} path={`variants.${i}.weight`} value={v.weight ?? 1} min={0.25} step={0.25} format={numberText} onChange={(weight) => updateVariant(i, { ...v, weight })} />
                  </Optional>
                ),
                cost: (
                  <Optional label="Cost" present={v.cost !== undefined} onAdd={() => updateVariant(i, { ...v, cost: { amount: 1, unit: 'gp' } })} onRemove={() => updateVariant(i, without(v, 'cost'))}>
                    <CostField label={`Variant ${i + 1} cost`} path={`variants.${i}.cost`} cost={v.cost ?? { amount: 1, unit: 'gp' }} onChange={(next) => updateVariant(i, { ...v, cost: next })} />
                  </Optional>
                ),
                remove: <RemoveButton label={`Remove variant ${i + 1}`} onClick={() => removeVariant(i)} />,
              },
            }))}
          />
          <div class="page-adds">
            <GhostAdd label="Variant" onAdd={addVariant} />
            <Button variant="ghost" class="page-ghost-add" onClick={clearVariants}>
              Remove variants
            </Button>
          </div>
        </div>
      ) : (
        <div class="statblock-section">
          <GhostAdd label="Variants" onAdd={startVariants} />
        </div>
      )}

      <Facts>
        {stats.weapon && (
          <>
            <dt>Damage</dt>
            <dd class="page-inline-row" data-control-path="weapon.damage">
              <DiceField
                label="Damage"
                path={stats.weapon.damage.flat === undefined ? 'weapon.damage.dice' : 'weapon.damage.flat'}
                value={stats.weapon.damage.dice ?? stats.weapon.damage.flat ?? '1d6'}
                flat
                onChange={(roll) => updateWeapon({ ...stats.weapon!, damage: { ...(typeof roll === 'number' ? { flat: roll } : { dice: roll }), type: stats.weapon!.damage.type } })}
              />
              <ListPick
                label="Damage type"
                path="weapon.damage.type"
                value={stats.weapon.damage.type}
                options={DAMAGE_TYPES}
                onChange={(type) => updateWeapon({ ...stats.weapon!, damage: { ...stats.weapon!.damage, type } })}
              />
            </dd>

            <dt>Properties</dt>
            <dd>
              <EditableLine
                path="weapon.properties"
                label="Weapon properties"
                controls={['weapon.range', 'weapon.range.normal', 'weapon.range.long', 'weapon.ammunition', 'weapon.versatile']}
                editor={
                  <>
                    <div class="page-chip-group" role="group" aria-label="Weapon properties">
                      {WEAPON_PROPERTIES.map((prop) => (
                        <ToggleChip key={prop.id} label={prop.label} value={hasProperty(stats.weapon!, prop.id)} onChange={(pressed) => toggleProperty(stats.weapon!, prop.id, pressed)} />
                      ))}
                    </div>
                    {(stats.weapon.range || stats.weapon.ammunition !== undefined || stats.weapon.versatile !== undefined) && (
                      <Fields>
                        {stats.weapon.range && (
                          <Field label="Range" path="weapon.range">
                            <span class="page-inline-group">
                              <Scrub
                                label="Normal range"
                                path="weapon.range.normal"
                                value={stats.weapon.range.normal}
                                min={5}
                                step={5}
                                onChange={(normal) => updateWeapon({ ...stats.weapon!, range: { normal, long: Math.max(normal, stats.weapon!.range!.long) } })}
                              />
                              <span>/</span>
                              <Scrub
                                label="Long range"
                                path="weapon.range.long"
                                value={stats.weapon.range.long}
                                min={stats.weapon.range.normal}
                                step={5}
                                onChange={(long) => updateWeapon({ ...stats.weapon!, range: { ...stats.weapon!.range!, long } })}
                              />
                              <span>ft.</span>
                            </span>
                          </Field>
                        )}
                        {stats.weapon.ammunition !== undefined && (
                          <Field label="Ammunition">
                            <SuggestText
                              label="Ammunition"
                              path="weapon.ammunition"
                              value={stats.weapon.ammunition}
                              options={AMMUNITION}
                              placeholder="Arrow"
                              onChange={(ammunition) => updateWeapon({ ...stats.weapon!, ammunition: ammunition ?? '' })}
                            />
                          </Field>
                        )}
                        {stats.weapon.versatile !== undefined && (
                          <Field label="Two-handed">
                            <DiceField label="Versatile dice" path="weapon.versatile" value={stats.weapon.versatile} onChange={(versatile) => updateWeapon({ ...stats.weapon!, versatile: String(versatile) })} />
                          </Field>
                        )}
                      </Fields>
                    )}
                  </>
                }
              >
                {propertiesSummary(stats.weapon)}
              </EditableLine>
            </dd>

            <dt>Mastery</dt>
            <dd>
              <ListPick label="Mastery" path="weapon.mastery" value={stats.weapon.mastery.ref} options={MASTERY_OPTIONS} onChange={(ref) => updateWeapon({ ...stats.weapon!, mastery: { ref } })} />
            </dd>
          </>
        )}

        {stats.armor && (
          <>
            <dt>Armor Class</dt>
            <dd class="page-inline-row">
              <span class="page-inline-group">
                {isShield && <span>+</span>}
                <Scrub label="Armor Class" path="armor.ac" value={stats.armor.ac} min={1} onChange={(ac) => updateArmor({ ...stats.armor!, ac })} />
              </span>
              {!isShield && (
                <>
                  <ToggleChip
                    label="+ Dex modifier"
                    path="armor.dex"
                    value={Boolean(stats.armor.dex)}
                    onChange={(dex) => updateArmor(dex ? { ...stats.armor!, dex: true } : without(stats.armor!, 'dex', 'dexMax'))}
                  />
                  {stats.armor.dex && (
                    <span class="page-inline-group">
                      <ToggleChip
                        label="max"
                        path="armor.dexMax-toggle"
                        value={stats.armor.dexMax !== undefined}
                        onChange={(capped) => updateArmor(capped ? { ...stats.armor!, dexMax: 2 } : without(stats.armor!, 'dexMax'))}
                      />
                      {stats.armor.dexMax !== undefined && (
                        <Scrub label="Most the Dexterity modifier adds" path="armor.dexMax" value={stats.armor.dexMax} min={1} onChange={(dexMax) => updateArmor({ ...stats.armor!, dexMax })} />
                      )}
                    </span>
                  )}
                </>
              )}
            </dd>

            {!isShield && (
              <>
                <dt>Strength</dt>
                <dd>
                  <Optional
                    label="Strength requirement"
                    present={stats.armor.strength !== undefined}
                    onAdd={() => updateArmor({ ...stats.armor!, strength: 13 })}
                    onRemove={() => updateArmor(without(stats.armor!, 'strength'))}
                  >
                    <span>Str</span>
                    <Scrub label="Strength requirement" path="armor.strength" value={stats.armor.strength ?? 13} min={1} onChange={(strength) => updateArmor({ ...stats.armor!, strength })} />
                  </Optional>
                </dd>
                <dt>Stealth</dt>
                <dd>
                  <ToggleChip
                    label="Disadvantage"
                    path="armor.stealthDisadvantage"
                    value={Boolean(stats.armor.stealthDisadvantage)}
                    onChange={(on) => updateArmor(on ? { ...stats.armor!, stealthDisadvantage: true } : without(stats.armor!, 'stealthDisadvantage'))}
                  />
                </dd>
              </>
            )}
          </>
        )}

        {stats.tool && (
          <>
            <dt>Ability</dt>
            <dd>
              <ListPick label="Tool ability" path="tool.ability" value={stats.tool.ability} options={ABILITY_OPTIONS} onChange={(ability) => updateTool({ ...stats.tool!, ability: ability as Ability })} />
            </dd>
            <dt>Utilize</dt>
            <dd>
              <EditText prose hideLabel label="Utilize" path="tool.utilize" value={stats.tool.utilize} onChange={(utilize) => updateTool({ ...stats.tool!, utilize: utilize ?? '' })} />
            </dd>
            <dt>Craft</dt>
            <dd>
              {stats.tool.craft !== undefined ? (
                <EditText prose hideLabel label="Craft" path="tool.craft" value={stats.tool.craft} onChange={(craft) => updateTool(craft === undefined ? without(stats.tool!, 'craft') : { ...stats.tool!, craft })} />
              ) : (
                <GhostAdd label="Craft" onAdd={() => updateTool({ ...stats.tool!, craft: '' })} />
              )}
            </dd>
          </>
        )}

        {stats.mount && (
          <>
            <dt>Carrying Capacity</dt>
            <dd class="page-inline-group">
              <Scrub label="Carrying Capacity" path="mount.carryingCapacity" value={stats.mount.carryingCapacity} min={1} step={10} onChange={(carryingCapacity) => updateMount({ carryingCapacity })} />
              <span>lb.</span>
            </dd>
          </>
        )}

        {stats.vehicle && (
          <>
            <dt>Speed</dt>
            <dd class="page-inline-group">
              <Scrub label="Speed" path="vehicle.speedMph" value={stats.vehicle.speedMph} min={0.5} step={0.5} format={numberText} onChange={(speedMph) => updateVehicle({ ...stats.vehicle!, speedMph })} />
              <span>mph</span>
            </dd>
            <dt>Crew</dt>
            <dd>
              <Scrub label="Crew" path="vehicle.crew" value={stats.vehicle.crew} min={1} onChange={(crew) => updateVehicle({ ...stats.vehicle!, crew })} />
            </dd>
            <dt>Passengers</dt>
            <dd>
              <Optional
                label="Passengers"
                present={stats.vehicle.passengers !== undefined}
                onAdd={() => updateVehicle({ ...stats.vehicle!, passengers: 10 })}
                onRemove={() => updateVehicle(without(stats.vehicle!, 'passengers'))}
              >
                <Scrub label="Passengers" path="vehicle.passengers" value={stats.vehicle.passengers ?? 1} min={1} onChange={(passengers) => updateVehicle({ ...stats.vehicle!, passengers })} />
              </Optional>
            </dd>
            <dt>Cargo</dt>
            <dd>
              <Optional
                label="Cargo"
                present={stats.vehicle.cargoTons !== undefined}
                onAdd={() => updateVehicle({ ...stats.vehicle!, cargoTons: 1 })}
                onRemove={() => updateVehicle(without(stats.vehicle!, 'cargoTons'))}
              >
                <Scrub label="Cargo" path="vehicle.cargoTons" value={stats.vehicle.cargoTons ?? 1} min={0.5} step={0.5} format={numberText} onChange={(cargoTons) => updateVehicle({ ...stats.vehicle!, cargoTons })} />
                <span>{(stats.vehicle.cargoTons ?? 1) > 1 ? 'tons' : 'ton'}</span>
              </Optional>
            </dd>
            <dt>AC</dt>
            <dd>
              <Scrub label="Vehicle AC" path="vehicle.ac" value={stats.vehicle.ac} min={1} onChange={(ac) => updateVehicle({ ...stats.vehicle!, ac })} />
            </dd>
            <dt>HP</dt>
            <dd>
              <Scrub label="Vehicle HP" path="vehicle.hp" value={stats.vehicle.hp} min={1} step={10} onChange={(hp) => updateVehicle({ ...stats.vehicle!, hp })} />
            </dd>
            <dt>Damage Threshold</dt>
            <dd>
              <Optional
                label="Damage Threshold"
                present={stats.vehicle.damageThreshold !== undefined}
                onAdd={() => updateVehicle({ ...stats.vehicle!, damageThreshold: 15 })}
                onRemove={() => updateVehicle(without(stats.vehicle!, 'damageThreshold'))}
              >
                <Scrub label="Damage Threshold" path="vehicle.damageThreshold" value={stats.vehicle.damageThreshold ?? 1} min={1} onChange={(damageThreshold) => updateVehicle({ ...stats.vehicle!, damageThreshold })} />
              </Optional>
            </dd>
          </>
        )}

        {!hasVariants && !stats.mount && !stats.vehicle && (
          <>
            <dt>Weight</dt>
            <dd>
              <Optional label="Weight" present={stats.weight !== undefined} onAdd={() => patch({ weight: 1 })} onRemove={() => setStats(without(stats, 'weight', 'weightNote'))}>
                <Scrub label="Weight" path="weight" value={stats.weight ?? 1} min={0.25} step={0.25} format={numberText} onChange={(weight) => patch({ weight })} />
                <span>lb.</span>
                <EditText
                  label="Weight note"
                  path="weightNote"
                  value={stats.weightNote}
                  placeholder="note"
                  onChange={(weightNote) => setStats(weightNote === undefined ? without(stats, 'weightNote') : { ...stats, weightNote })}
                />
              </Optional>
            </dd>
          </>
        )}

        {!hasVariants && (
          <>
            <dt>Cost</dt>
            <dd data-control-path="cost">
              <CostField label="Cost" path="cost.amount" unitPath="cost.unit" cost={cost} onChange={(next) => patch({ cost: next })} />
            </dd>
          </>
        )}
      </Facts>
    </StatBlock>
  );
}
