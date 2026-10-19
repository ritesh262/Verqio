import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PriorityBadge, CustomSelect, CustomSelectOption } from '@/components/ui';

describe('Verqio — CustomSelect & Priority System Component Tests', () => {
  it('1. Renders PriorityBadge correctly for Urgent, High, and Standard', () => {
    const urgentHtml = renderToStaticMarkup(<PriorityBadge priority="urgent" />);
    expect(urgentHtml).toContain('is-urgent');
    expect(urgentHtml).toContain('Urgent');
    expect(urgentHtml).toContain('ds-priority-dot');

    const highHtml = renderToStaticMarkup(<PriorityBadge priority="high" />);
    expect(highHtml).toContain('is-high');
    expect(highHtml).toContain('High');

    const standardHtml = renderToStaticMarkup(<PriorityBadge priority="standard" />);
    expect(standardHtml).toContain('is-standard');
    expect(standardHtml).toContain('Standard');

    // Default when omitted
    const defaultHtml = renderToStaticMarkup(<PriorityBadge />);
    expect(defaultHtml).toContain('is-standard');
    expect(defaultHtml).toContain('Standard');
  });

  it('2. CustomSelect renders combobox button with label, options and ARIA attributes', () => {
    const options: CustomSelectOption<string>[] = [
      { value: 'standard', label: 'Standard', description: 'Normal priority', dotColor: '#10B981' },
      { value: 'high', label: 'High', description: 'High priority', dotColor: '#F59E0B' },
      { value: 'urgent', label: 'Urgent', description: 'Highest priority', dotColor: '#EF4444' },
    ];

    const html = renderToStaticMarkup(
      <CustomSelect<string>
        id="test-priority-select"
        label="Project Priority"
        options={options}
        value="high"
        onChange={() => {}}
      />
    );

    expect(html).toContain('Project Priority');
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('data-value="high"');
    expect(html).toContain('High');
    expect(html).toContain('value="urgent"');
    expect(html).toContain('value="standard"');
  });

  it('3. CustomSelect handles numeric options (e.g. revision rounds)', () => {
    const revOptions: CustomSelectOption<number>[] = [
      { value: 1, label: '1 Round of Revision' },
      { value: 2, label: '2 Rounds of Revision' },
      { value: 3, label: '3 Rounds of Revision' },
      { value: 5, label: '5 Rounds of Revision' },
    ];

    const html = renderToStaticMarkup(
      <CustomSelect<number>
        id="test-revision-select"
        label="Included Revision Rounds"
        options={revOptions}
        value={2}
        onChange={() => {}}
      />
    );

    expect(html).toContain('Included Revision Rounds');
    expect(html).toContain('2 Rounds of Revision');
    expect(html).toContain('value="2"');
    expect(html).toContain('value="5"');
  });

  it('4. CustomSelect renders size modifiers correctly', () => {
    const smHtml = renderToStaticMarkup(
      <CustomSelect
        options={[{ value: 'a', label: 'Alpha' }]}
        value="a"
        onChange={() => {}}
        size="sm"
      />
    );
    expect(smHtml).toContain('ds-select-sm');

    const lgHtml = renderToStaticMarkup(
      <CustomSelect
        options={[{ value: 'a', label: 'Alpha' }]}
        value="a"
        onChange={() => {}}
        size="lg"
      />
    );
    expect(lgHtml).toContain('ds-select-lg');
  });

  it('5. CustomSelect aligns with text inputs without conflicting margin-bottom or double gaps', () => {
    const html = renderToStaticMarkup(
      <CustomSelect
        options={[{ value: 'USD', label: 'USD ($)' }]}
        value="USD"
        label="Currency *"
        onChange={() => {}}
      />
    );
    expect(html).toContain('ds-custom-select-wrapper');
    expect(html).not.toContain('ds-form-group ds-custom-select-wrapper');
    expect(html).toContain('Currency');
    expect(html).toContain('*');
  });
});
