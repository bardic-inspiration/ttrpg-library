// The equipment create form's sheet (docs/site/create.md#the-equipment-form).
import type { Ability, Cost, CostUnit, EquipmentStats, Ref } from '#rulesets/dnd-5e-2024/types.ts';
import Button from '#site/components/shared/Button.tsx';
import DataTable from '#site/components/shared/DataTable.tsx';
import { ABILITIES, CycleChip, ToggleChip } from '#site/components/create/page/Chips.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import EditableLine from '#site/components/create/page/EditableLine.tsx';
import GhostAdd from '#site/components/create/page/GhostAdd.tsx';
import ListPick from '#site/components/create/page/ListPick.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import StatBlock from '#site/components/templates/parts/StatBlock.tsx';
import '#site/components/templates/parts/statblock.css';
import { damageText, numberText, propertyDetail } from '#site/rulesets/dnd-5e-2024/lib/equipment.ts';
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
        <p class="statblock-header__meta">
          <ListPick
            label="Group"
            path="group"
            value={stats.group}
            options={EQUIPMENT_LEAF_GROUPS.map((g) => ({ value: g.id, label: g.name }))}
            onChange={(nextGroup) => setStats(changeGroup(stats, nextGroup))}
          />
        </p>
      </header>

      <div class="statblock-section">
        <EditText
          prose
          label="Description"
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
              { key: 'cost', label: 'Cost' },
              { key: 'weight', label: 'Weight (lb.)' },
              { key: 'amount', label: 'Amount' },
              { key: 'storage', label: 'Storage' },
              { key: 'actions', label: '' },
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
                cost: v.cost ? (
                  <span class="page-inline-group">
                    <Scrub
                      label={`Variant ${i + 1} cost`}
                      path={`variants.${i}.cost`}
                      value={v.cost.amount}
                      min={1}
                      onChange={(amount) => updateVariant(i, { ...v, cost: { ...v.cost!, amount } })}
                    />
                    <CycleChip
                      label={`Variant ${i + 1} cost unit`}
                      value={v.cost.unit}
                      options={COST_UNITS}
                      onChange={(unit) => updateVariant(i, { ...v, cost: { ...v.cost!, unit } })}
                    />
                  </span>
                ) : (
                  <GhostAdd
                    label="Cost"
                    onAdd={() => updateVariant(i, { ...v, cost: { amount: 1, unit: 'gp' } })}
                  />
                ),
                weight:
                  v.weight !== undefined ? (
                    <Scrub
                      label={`Variant ${i + 1} weight`}
                      path={`variants.${i}.weight`}
                      value={v.weight}
                      min={0.25}
                      step={0.25}
                      format={numberText}
                      onChange={(weight) => updateVariant(i, { ...v, weight })}
                    />
                  ) : (
                    <GhostAdd label="Weight" onAdd={() => updateVariant(i, { ...v, weight: 1 })} />
                  ),
                amount:
                  v.amount !== undefined ? (
                    <Scrub
                      label={`Variant ${i + 1} amount`}
                      path={`variants.${i}.amount`}
                      value={v.amount}
                      min={1}
                      onChange={(amount) => updateVariant(i, { ...v, amount })}
                    />
                  ) : (
                    <GhostAdd label="Amount" onAdd={() => updateVariant(i, { ...v, amount: 20 })} />
                  ),
                storage: (
                  <EditText
                    label={`Variant ${i + 1} storage`}
                    path={`variants.${i}.storage`}
                    value={v.storage}
                    placeholder="—"
                    onChange={(storage) => {
                      const next = { ...v };
                      if (storage === undefined) delete next.storage;
                      else next.storage = storage;
                      updateVariant(i, next);
                    }}
                  />
                ),
                actions: (
                  <Button variant="ghost" onClick={() => removeVariant(i)} aria-label={`Remove variant ${i + 1}`}>
                    Remove
                  </Button>
                ),
              },
            }))}
          />
          <div class="page-inline-group">
            <GhostAdd label="Add variant" onAdd={addVariant} />
            <Button variant="ghost" onClick={clearVariants}>
              Remove variants
            </Button>
          </div>
        </div>
      ) : (
        <div class="statblock-section">
          <GhostAdd label="Variants" onAdd={startVariants} />
        </div>
      )}

      <dl class="facts" data-layout="lines">
        {stats.weapon && (
          <>
            <div class="facts__item">
              <dt>Damage</dt>
              <dd>
                <EditableLine
                  path="weapon.damage"
                  label="Damage"
                  controls={['weapon.damage', 'weapon.damage.dice', 'weapon.damage.flat', 'weapon.damage.type']}
                  editor={
                    <div class="page-card-fields">
                      <CycleChip
                        label="Damage kind"
                        value={stats.weapon.damage.flat !== undefined ? 'flat' : 'dice'}
                        options={[
                          { value: 'dice', label: 'Dice' },
                          { value: 'flat', label: 'Flat' },
                        ]}
                        onChange={(kind) => {
                          const weapon = stats.weapon!;
                          if (kind === 'flat') {
                            updateWeapon({ ...weapon, damage: { flat: weapon.damage.flat ?? 1, type: weapon.damage.type } });
                          } else {
                            updateWeapon({ ...weapon, damage: { dice: weapon.damage.dice ?? '1d6', type: weapon.damage.type } });
                          }
                        }}
                      />
                      {stats.weapon.damage.flat !== undefined ? (
                        <Scrub
                          label="Flat damage"
                          path="weapon.damage.flat"
                          value={stats.weapon.damage.flat}
                          min={1}
                          onChange={(flat) => updateWeapon({ ...stats.weapon!, damage: { flat, type: stats.weapon!.damage.type } })}
                        />
                      ) : (
                        <EditText
                          label="Damage dice"
                          path="weapon.damage.dice"
                          value={stats.weapon.damage.dice}
                          placeholder="1d6"
                          onChange={(dice) =>
                            updateWeapon({ ...stats.weapon!, damage: { dice: dice ?? '1d6', type: stats.weapon!.damage.type } })
                          }
                        />
                      )}
                      <ListPick
                        label="Damage type"
                        path="weapon.damage.type"
                        value={stats.weapon.damage.type}
                        options={DAMAGE_TYPES}
                        onChange={(type) => updateWeapon({ ...stats.weapon!, damage: { ...stats.weapon!.damage, type } })}
                      />
                    </div>
                  }
                >
                  {damageText(stats.weapon.damage)}
                </EditableLine>
              </dd>
            </div>

            <div class="facts__item">
              <dt>Properties</dt>
              <dd>
                <EditableLine
                  path="weapon.properties"
                  label="Weapon properties"
                  controls={[
                    'weapon.properties',
                    'weapon.range',
                    'weapon.range.normal',
                    'weapon.range.long',
                    'weapon.ammunition',
                    'weapon.versatile',
                  ]}
                  editor={
                    <div class="page-card-fields">
                      <div class="page-chip-group" role="group" aria-label="Weapon properties" data-control-path="weapon.properties">
                        {WEAPON_PROPERTIES.map((prop) => (
                          <ToggleChip
                            key={prop.id}
                            label={prop.label}
                            value={hasProperty(stats.weapon!, prop.id)}
                            onChange={(pressed) => toggleProperty(stats.weapon!, prop.id, pressed)}
                          />
                        ))}
                      </div>
                      {stats.weapon.range && (
                        <div class="page-inline-group" data-control-path="weapon.range">
                          <span>Range</span>
                          <Scrub
                            label="Normal range"
                            path="weapon.range.normal"
                            value={stats.weapon.range.normal}
                            min={5}
                            step={5}
                            onChange={(normal) =>
                              updateWeapon({ ...stats.weapon!, range: { ...stats.weapon!.range!, normal } })
                            }
                          />
                          <span>/</span>
                          <Scrub
                            label="Long range"
                            path="weapon.range.long"
                            value={stats.weapon.range.long}
                            min={5}
                            step={5}
                            onChange={(long) => updateWeapon({ ...stats.weapon!, range: { ...stats.weapon!.range!, long } })}
                          />
                          <span>ft.</span>
                        </div>
                      )}
                      {stats.weapon.ammunition !== undefined && (
                        <div class="page-inline-group">
                          <span>Ammunition</span>
                          <EditText
                            label="Ammunition"
                            path="weapon.ammunition"
                            value={stats.weapon.ammunition}
                            placeholder="Arrow"
                            onChange={(ammunition) => updateWeapon({ ...stats.weapon!, ammunition: ammunition ?? '' })}
                          />
                        </div>
                      )}
                      {stats.weapon.versatile !== undefined && (
                        <div class="page-inline-group">
                          <span>Versatile</span>
                          <EditText
                            label="Versatile dice"
                            path="weapon.versatile"
                            value={stats.weapon.versatile}
                            placeholder="1d8"
                            onChange={(versatile) => updateWeapon({ ...stats.weapon!, versatile: versatile ?? '' })}
                          />
                        </div>
                      )}
                    </div>
                  }
                >
                  {propertiesSummary(stats.weapon)}
                </EditableLine>
              </dd>
            </div>

            <div class="facts__item">
              <dt>Mastery</dt>
              <dd>
                <ListPick
                  label="Mastery"
                  path="weapon.mastery"
                  value={stats.weapon.mastery.ref}
                  options={MASTERY_OPTIONS}
                  onChange={(ref) => updateWeapon({ ...stats.weapon!, mastery: { ref } })}
                />
              </dd>
            </div>
          </>
        )}

        {stats.armor && (
          <>
            <div class="facts__item">
              <dt>Armor Class</dt>
              <dd class="page-inline-group">
                {isShield && <span>+</span>}
                <Scrub
                  label="Armor Class"
                  path="armor.ac"
                  value={stats.armor.ac}
                  min={1}
                  onChange={(ac) => updateArmor({ ...stats.armor!, ac })}
                />
                {!isShield && (
                  <>
                    <ToggleChip
                      label="+ Dex"
                      path="armor.dex"
                      value={Boolean(stats.armor.dex)}
                      onChange={(dex) => {
                        const next: Armor = { ...stats.armor! };
                        if (dex) next.dex = true;
                        else {
                          delete next.dex;
                          delete next.dexMax;
                        }
                        updateArmor(next);
                      }}
                    />
                    {stats.armor.dex && (
                      <>
                        <ToggleChip
                          label="Max Dex"
                          value={stats.armor.dexMax !== undefined}
                          onChange={(capped) => {
                            const next: Armor = { ...stats.armor! };
                            if (capped) next.dexMax = 2;
                            else delete next.dexMax;
                            updateArmor(next);
                          }}
                        />
                        {stats.armor.dexMax !== undefined && (
                          <Scrub
                            label="Max Dex"
                            path="armor.dexMax"
                            value={stats.armor.dexMax}
                            min={1}
                            onChange={(dexMax) => updateArmor({ ...stats.armor!, dexMax })}
                          />
                        )}
                      </>
                    )}
                  </>
                )}
              </dd>
            </div>

            {!isShield && (
              <>
                <div class="facts__item">
                  <dt>Strength</dt>
                  <dd class="page-inline-group">
                    {stats.armor.strength !== undefined ? (
                      <>
                        <span>Str</span>
                        <Scrub
                          label="Strength requirement"
                          path="armor.strength"
                          value={stats.armor.strength}
                          min={1}
                          onChange={(strength) => updateArmor({ ...stats.armor!, strength })}
                        />
                        <Button
                          variant="ghost"
                          onClick={() => {
                            const next: Armor = { ...stats.armor! };
                            delete next.strength;
                            updateArmor(next);
                          }}
                        >
                          Remove
                        </Button>
                      </>
                    ) : (
                      <GhostAdd
                        label="Strength"
                        onAdd={() => updateArmor({ ...stats.armor!, strength: 13 })}
                      />
                    )}
                  </dd>
                </div>

                <div class="facts__item">
                  <dt>Stealth</dt>
                  <dd>
                    <ToggleChip
                      label="Disadvantage"
                      path="armor.stealthDisadvantage"
                      value={Boolean(stats.armor.stealthDisadvantage)}
                      onChange={(stealthDisadvantage) => {
                        const next: Armor = { ...stats.armor! };
                        if (stealthDisadvantage) next.stealthDisadvantage = true;
                        else delete next.stealthDisadvantage;
                        updateArmor(next);
                      }}
                    />
                  </dd>
                </div>
              </>
            )}
          </>
        )}

        {stats.tool && (
          <>
            <div class="facts__item">
              <dt>Ability</dt>
              <dd>
                <ListPick
                  label="Tool ability"
                  path="tool.ability"
                  value={stats.tool.ability}
                  options={ABILITY_OPTIONS}
                  onChange={(ability) => updateTool({ ...stats.tool!, ability: ability as Ability })}
                />
              </dd>
            </div>

            <div class="facts__item">
              <dt>Utilize</dt>
              <dd>
                <EditText
                  prose
                  label="Utilize"
                  path="tool.utilize"
                  value={stats.tool.utilize}
                  onChange={(utilize) => updateTool({ ...stats.tool!, utilize: utilize ?? '' })}
                />
              </dd>
            </div>

            <div class="facts__item">
              <dt>Craft</dt>
              <dd>
                {stats.tool.craft !== undefined ? (
                  <EditText
                    prose
                    label="Craft"
                    path="tool.craft"
                    value={stats.tool.craft}
                    onChange={(craft) => {
                      const next: Tool = { ...stats.tool! };
                      if (craft === undefined) delete next.craft;
                      else next.craft = craft;
                      updateTool(next);
                    }}
                  />
                ) : (
                  <GhostAdd label="Craft" onAdd={() => updateTool({ ...stats.tool!, craft: '' })} />
                )}
              </dd>
            </div>
          </>
        )}

        {stats.mount && (
          <div class="facts__item">
            <dt>Carrying Capacity</dt>
            <dd class="page-inline-group">
              <Scrub
                label="Carrying Capacity"
                path="mount.carryingCapacity"
                value={stats.mount.carryingCapacity}
                min={1}
                step={10}
                onChange={(carryingCapacity) => updateMount({ carryingCapacity })}
              />
              <span>lb.</span>
            </dd>
          </div>
        )}

        {stats.vehicle && (
          <>
            <div class="facts__item">
              <dt>Speed</dt>
              <dd class="page-inline-group">
                <Scrub
                  label="Speed"
                  path="vehicle.speedMph"
                  value={stats.vehicle.speedMph}
                  min={0.5}
                  step={0.5}
                  format={numberText}
                  onChange={(speedMph) => updateVehicle({ ...stats.vehicle!, speedMph })}
                />
                <span>mph</span>
              </dd>
            </div>
            <div class="facts__item">
              <dt>Crew</dt>
              <dd>
                <Scrub
                  label="Crew"
                  path="vehicle.crew"
                  value={stats.vehicle.crew}
                  min={1}
                  onChange={(crew) => updateVehicle({ ...stats.vehicle!, crew })}
                />
              </dd>
            </div>
            <div class="facts__item">
              <dt>Passengers</dt>
              <dd class="page-inline-group">
                {stats.vehicle.passengers !== undefined ? (
                  <>
                    <Scrub
                      label="Passengers"
                      path="vehicle.passengers"
                      value={stats.vehicle.passengers}
                      min={1}
                      onChange={(passengers) => updateVehicle({ ...stats.vehicle!, passengers })}
                    />
                    <Button
                      variant="ghost"
                      onClick={() => {
                        const next: Vehicle = { ...stats.vehicle! };
                        delete next.passengers;
                        updateVehicle(next);
                      }}
                    >
                      Remove
                    </Button>
                  </>
                ) : (
                  <GhostAdd
                    label="Passengers"
                    onAdd={() => updateVehicle({ ...stats.vehicle!, passengers: 10 })}
                  />
                )}
              </dd>
            </div>
            <div class="facts__item">
              <dt>Cargo</dt>
              <dd class="page-inline-group">
                {stats.vehicle.cargoTons !== undefined ? (
                  <>
                    <Scrub
                      label="Cargo"
                      path="vehicle.cargoTons"
                      value={stats.vehicle.cargoTons}
                      min={0.5}
                      step={0.5}
                      format={numberText}
                      onChange={(cargoTons) => updateVehicle({ ...stats.vehicle!, cargoTons })}
                    />
                    <span>tons</span>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        const next: Vehicle = { ...stats.vehicle! };
                        delete next.cargoTons;
                        updateVehicle(next);
                      }}
                    >
                      Remove
                    </Button>
                  </>
                ) : (
                  <GhostAdd
                    label="Cargo"
                    onAdd={() => updateVehicle({ ...stats.vehicle!, cargoTons: 1 })}
                  />
                )}
              </dd>
            </div>
            <div class="facts__item">
              <dt>AC</dt>
              <dd>
                <Scrub
                  label="Vehicle AC"
                  path="vehicle.ac"
                  value={stats.vehicle.ac}
                  min={1}
                  onChange={(ac) => updateVehicle({ ...stats.vehicle!, ac })}
                />
              </dd>
            </div>
            <div class="facts__item">
              <dt>HP</dt>
              <dd>
                <Scrub
                  label="Vehicle HP"
                  path="vehicle.hp"
                  value={stats.vehicle.hp}
                  min={1}
                  step={10}
                  onChange={(hp) => updateVehicle({ ...stats.vehicle!, hp })}
                />
              </dd>
            </div>
            <div class="facts__item">
              <dt>Damage Threshold</dt>
              <dd class="page-inline-group">
                {stats.vehicle.damageThreshold !== undefined ? (
                  <>
                    <Scrub
                      label="Damage Threshold"
                      path="vehicle.damageThreshold"
                      value={stats.vehicle.damageThreshold}
                      min={1}
                      onChange={(damageThreshold) => updateVehicle({ ...stats.vehicle!, damageThreshold })}
                    />
                    <Button
                      variant="ghost"
                      onClick={() => {
                        const next: Vehicle = { ...stats.vehicle! };
                        delete next.damageThreshold;
                        updateVehicle(next);
                      }}
                    >
                      Remove
                    </Button>
                  </>
                ) : (
                  <GhostAdd
                    label="Damage Threshold"
                    onAdd={() => updateVehicle({ ...stats.vehicle!, damageThreshold: 15 })}
                  />
                )}
              </dd>
            </div>
          </>
        )}

        {!hasVariants && !stats.mount && !stats.vehicle && (
          <div class="facts__item">
            <dt>Weight</dt>
            <dd class="page-inline-group">
              {stats.weight !== undefined ? (
                <>
                  <Scrub
                    label="Weight"
                    path="weight"
                    value={stats.weight}
                    min={0.25}
                    step={0.25}
                    format={numberText}
                    onChange={(weight) => patch({ weight })}
                  />
                  <span>lb.</span>
                  <EditText
                    label="Weight note"
                    path="weightNote"
                    value={stats.weightNote}
                    placeholder="note"
                    onChange={(weightNote) => {
                      const next: EquipmentStats = { ...stats };
                      if (weightNote === undefined) delete next.weightNote;
                      else next.weightNote = weightNote;
                      setStats(next);
                    }}
                  />
                  <Button
                    variant="ghost"
                    onClick={() => {
                      const next: EquipmentStats = { ...stats };
                      delete next.weight;
                      delete next.weightNote;
                      setStats(next);
                    }}
                  >
                    Remove
                  </Button>
                </>
              ) : (
                <GhostAdd label="Weight" onAdd={() => patch({ weight: 1 })} />
              )}
            </dd>
          </div>
        )}

        {!hasVariants && (
          <div class="facts__item">
            <dt>Cost</dt>
            <dd class="page-inline-group" data-control-path="cost">
              <Scrub
                label="Cost"
                path="cost.amount"
                value={cost.amount}
                min={1}
                onChange={(amount) => patch({ cost: { ...cost, amount } })}
              />
              <CycleChip
                label="Cost unit"
                path="cost.unit"
                value={cost.unit}
                options={COST_UNITS}
                onChange={(unit) => patch({ cost: { ...cost, unit } })}
              />
            </dd>
          </div>
        )}
      </dl>
    </StatBlock>
  );
}
