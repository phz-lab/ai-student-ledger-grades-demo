export const gradeColumns = {
  subjectCurrentStatus: { title: '学科成绩', category: 'academic', collection: 'academicResults' },
  ieltsCurrentStatus: { title: '语培成绩', category: 'language', collection: 'languageResults' },
  highEndBackground: { title: '竞赛背提', category: 'competition', collection: 'competitionResults' },
};

const scoreLabels = {
  mock: '模考', predicted: '老师评估', expected: '家长期望', actual: '实考',
  school: '校内成绩', reported: '报告成绩', baseline: '起始成绩', fullMock: '全真模考',
};
const present = value => value != null && String(value).trim() !== '' && String(value).trim() !== '--';

function scoreText(entry) {
  const primary = [entry.total, entry.grade].find(present);
  if (primary != null) return String(primary);
  const sections = Object.entries(entry.subscores || {}).filter(([, value]) => present(value));
  return sections.map(([key, value]) => `${{ L: '听', R: '读', W: '写', S: '说' }[key] || key} ${value}`).join(' · ');
}

function groupTitle(column, subject, courses) {
  if (column.category === 'language') {
    if (/^(ielts|雅思)$/i.test(subject)) return '雅思';
    if (/^(toefl|托福)$/i.test(subject)) return '托福';
  }
  const exact = courses.find(item => [item.system, item.board, item.subject].filter(Boolean).join(' ') === subject);
  const matching = courses.filter(item => item.subject === subject);
  const course = exact || (matching.length === 1 ? matching[0] : null);
  return {
    label: course?.subject || subject,
    context: course ? [course.system, course.board].filter(Boolean).join(' ') : '',
    identifier: course ? [course.system, course.board, course.subject].filter(Boolean).join(' · ') : subject,
  };
}

function gradeGroups(column, student) {
  const details = student.studyManagerDetails || {};
  const courses = details.courses || [];
  const rows = [...(details[column.collection] || [])].sort((left, right) => String(right.date || '').localeCompare(String(left.date || '')));
  const groups = new Map();
  function ensureGroup(subject) {
    const display = groupTitle(column, subject, courses);
    const label = typeof display === 'string' ? display : display.label;
    const context = typeof display === 'string' ? '' : display.context;
    const key = [label, context].join('|');
    const identifier = typeof display === 'string' ? display : display.identifier;
    if (!groups.has(key)) groups.set(key, { key, label, context, identifier, records: [], enrolled: false });
    return groups.get(key);
  }
  for (const entry of rows) {
    if (!present(entry.subject)) continue;
    const hasScore = present(scoreText(entry));
    if (!hasScore && column.category !== 'academic') continue;
    const group = ensureGroup(entry.subject.trim());
    if (hasScore) group.records.push(entry);
  }
  if (column.category === 'competition' && present(student.highEndBackground)) {
    const products = student.highEndBackground.split(/[、，,\/\n]+/).map(value => value.trim()).filter(Boolean);
    for (const product of products) ensureGroup(product).enrolled = true;
  }
  return [...groups.values()];
}

function labelFor(column, entry) {
  if (column.category === 'competition') return entry.source || scoreLabels[entry.kind] || '成绩';
  return scoreLabels[entry.kind] || entry.source || '成绩';
}

function previewRecords(column, records) {
  if (column.category === 'academic') {
    const priority = ['mock', 'predicted', 'expected'].map(kind => records.find(entry => entry.kind === kind)).filter(Boolean);
    return priority.length ? priority : records.slice(0, 1);
  }
  if (column.category === 'language') {
    const current = records.find(entry => ['actual', 'mock'].includes(entry.kind)) || records[0];
    const expected = records.find(entry => entry.kind === 'expected' && entry !== current);
    return [current, expected].filter(Boolean);
  }
  return [records.find(entry => entry.kind === 'actual') || records[0]].filter(Boolean);
}

function previewScore(column, entry) {
  if (column.category === 'language' && ![entry.total, entry.grade].some(present)) {
    const count = Object.values(entry.subscores || {}).filter(present).length;
    if (count > 1) return `${count} 项单项分`;
  }
  return scoreText(entry);
}

export function createGradeOverview(React, Drawer) {
  const h = React.createElement;
  return function GradeOverview({ column, student, legacy, onEvidence }) {
    const [open, setOpen] = React.useState(false);
    const groups = gradeGroups(column, student);
    const academic = column.category === 'academic';
    const visibleGroups = academic ? groups : groups.slice(0, 2);
    return h(React.Fragment, null,
      h('button', {
        type: 'button', className: academic ? 'ledger-grade-trigger is-academic' : 'ledger-grade-trigger',
        onClick: () => setOpen(true), 'aria-expanded': open,
        'aria-label': `${student.studentName} · 查看${column.title}明细`,
      },
      visibleGroups.length ? visibleGroups.map(group => {
        const preview = previewRecords(column, group.records);
        return h('span', { className: 'ledger-grade-line', key: group.key },
          h('strong', { className: 'ledger-grade-identifier' }, academic ? group.identifier : group.label),
          h('span', { className: 'ledger-grade-values' },
            preview.length ? preview.map(entry => h('span', { key: entry.kind },
              h('span', { className: 'ledger-grade-label' }, labelFor(column, entry)),
              h('b', null, previewScore(column, entry)))) : h('span', { className: 'ledger-grade-label' }, group.enrolled ? '已报名' : '暂无成绩')));
      }) : h('span', { className: 'ledger-grade-label' }, '暂无成绩'),
      h('span', { className: 'ledger-grade-more' }, groups.length > visibleGroups.length ? `查看全部 ${groups.length} 项 ›` : '查看明细 ›')),
      open && h(Drawer, {
        rootClassName: 'ledger-grade-drawer', title: column.title, open,
        width: 'min(540px, 100vw)', onClose: () => setOpen(false),
      },
      h('div', { className: 'ledger-grade-student' }, h('strong', null, student.studentName), h('span', null, '演示数据')),
      groups.length ? groups.map(group => h('section', { className: 'ledger-grade-group', key: group.key },
        h('h3', null, academic ? group.identifier : group.label),
        group.records.length ? group.records.map((entry, index) => h('div', { className: 'ledger-grade-record', key: index },
          h('div', null, h('span', null, labelFor(column, entry)), h('strong', null, scoreText(entry))),
          h('p', null, [entry.date, entry.detail].filter(Boolean).join(' · ')),
          entry.evidence && h('button', { type: 'button', className: 'ledger-grade-evidence', onClick: () => onEvidence({ ...entry, grade: scoreText(entry) }) }, entry.evidence.title),
        )) : h('p', { className: 'ledger-grade-label' }, group.enrolled ? '已报名 · 暂无成绩' : '暂无成绩')))
        : h('p', { className: 'ledger-grade-label' }, '暂无已记录的成绩。'),
      legacy && h('details', { className: 'ledger-grade-legacy' }, h('summary', null, '现有成绩记录与操作'), legacy()),
    ));
  };
}
