// A repeat list the style guide shows working (docs/site/components.md#component-reference "Repeat list").
import { useState } from 'preact/hooks';
import RepeatList from '../components/shared/RepeatList.tsx';

export default function RepeatListDemo() {
  const [items, setItems] = useState(['Rend', 'Bite', 'Tail Sweep']);
  return (
    <RepeatList
      label="Sample actions"
      noun="action"
      items={items}
      create={() => 'New action'}
      onChange={setItems}
      summary={(item) => <em>{item}.</em>}
      render={(item, i) => (
        <label>
          Name
          <input type="text" value={item} onInput={(event) => setItems(items.map((x, at) => (at === i ? event.currentTarget.value : x)))} />
        </label>
      )}
    />
  );
}
