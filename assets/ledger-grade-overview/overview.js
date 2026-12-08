export const gradeColumns = {
  subjectCurrentStatus: { title: '学科与选课', category: 'academic', collection: 'academicResults' },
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

function languageLabel(subject) {
  if (/^(ielts|雅思)$/i.test(subject)) return '雅思';
  if (/^(toefl|托福)$/i.test(subject)) return '托福';
  return subject;
}

const courseIdentity = item => [item.system, item.board, item.subject].filter(Boolean).join(' ');
const normalizeIdentity = value => value.trim().toUpperCase()
  .replace(/\s+/g, ' ')
  .replace(/^A[- ]?LEVEL(?= |$)/, 'A-LEVEL');

function academicGroups(student, selectedCourses) {
  const details = student.studyManagerDetails || {};
  const groups = new Map();
  function addCourse(course, selected) {
    const identifier = courseIdentity(course);
    const key = normalizeIdentity(identifier);
    const system = /^A[- ]?LEVEL$/i.test(course.system || '') ? 'A-Level' : course.system;
    if (!groups.has(key)) {
      groups.set(key, {
        key, label: course.subject, context: [system, course.board].filter(Boolean).join(' · '),
        identifier, records: [], enrolled: selected,
      });
    }
    return groups.get(key);
  }

  for (const course of selectedCourses) addCourse(course, true);
  const knownCourses = new Map([...selectedCourses, ...(details.courses || [])]
    .map(course => [normalizeIdentity(courseIdentity(course)), course]));
  const results = [...(details.academicResults || [])]
    .sort((left, right) => String(right.date || '').localeCompare(String(left.date || '')));

  for (const entry of results) {
    if (!present(entry.subject) || !present(scoreText(entry))) continue;
    const subject = entry.subject.trim();
    const exact = knownCourses.get(normalizeIdentity(subject));
    const matching = [...knownCourses.values()].filter(course => course.subject === subject);
    const course = exact || (matching.length === 1 ? matching[0] : { subject });
    addCourse(course, false).records.push(entry);
  }
  return [...groups.values()];
}

function academicSections(groups) {
  const sections = new Map();
  for (const group of groups) {
    const heading = group.enrolled ? group.context || '选课信息待补' : '未关联选课的成绩';
    if (!sections.has(heading)) sections.set(heading, []);
    sections.get(heading).push(group);
  }
  return sections;
}

function gradeGroups(column, student) {
  const details = student.studyManagerDetails || {};
  const rows = [...(details[column.collection] || [])]
    .sort((left, right) => String(right.date || '').localeCompare(String(left.date || '')));
  const groups = new Map();
  function ensureGroup(label) {
    if (!groups.has(label)) groups.set(label, { key: label, label, records: [], enrolled: false });
    return groups.get(label);
  }
  for (const entry of rows) {
    if (!present(entry.subject) || !present(scoreText(entry))) continue;
    const subject = entry.subject.trim();
    ensureGroup(column.category === 'language' ? languageLabel(subject) : subject).records.push(entry);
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
    const measured = records.find(entry => ['actual', 'mock', 'fullMock', 'school'].includes(entry.kind));
    return [measured || records[0]].filter(Boolean);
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
  return function GradeOverview({ column, student, courses = [], editCourses, legacy, onEvidence }) {
    const [open, setOpen] = React.useState(false);
    const academic = column.category === 'academic';
    const groups = academic ? academicGroups(student, courses) : gradeGroups(column, student);
    const selected = academic ? groups.filter(group => group.enrolled) : [];
    const visibleGroups = academic ? (selected.length ? selected : groups) : groups.slice(0, 2);
    function summaryRow(group) {
      const preview = previewRecords(column, group.records);
      return h('span', { className: 'ledger-grade-line', key: group.key },
        h('strong', { className: 'ledger-grade-identifier' }, academic && !group.enrolled ? group.identifier : group.label),
        h('span', { className: 'ledger-grade-values' },
          preview.length ? preview.map(entry => h('span', { key: entry.kind },
            h('span', { className: 'ledger-grade-label' }, labelFor(column, entry)),
            h('b', null, previewScore(column, entry)))) : h('span', { className: 'ledger-grade-label' }, !academic && group.enrolled ? '已报名' : '暂无成绩')));
    }
    return h(React.Fragment, null,
      h('button', {
        type: 'button', className: academic ? 'ledger-grade-trigger is-academic' : 'ledger-grade-trigger',
        onClick: () => setOpen(true), 'aria-expanded': open,
        'aria-label': `${student.studentName} · 查看${column.title}明细`,
      },
      visibleGroups.length ? academic
        ? [...academicSections(visibleGroups)].map(([heading, items]) =>
          h('span', { className: 'ledger-academic-section', key: heading },
            h('span', { className: 'ledger-academic-heading' }, heading), items.map(summaryRow)))
        : visibleGroups.map(summaryRow)
        : h('span', { className: 'ledger-grade-label' }, academic ? '暂无选课或成绩' : '暂无成绩'),
      h('span', { className: 'ledger-grade-more' }, academic ? (groups.length > visibleGroups.length ? `明细另有 ${groups.length - visibleGroups.length} 科成绩 ›` : '查看选课与成绩 ›')
        : groups.length > visibleGroups.length ? `查看全部 ${groups.length} 项 ›` : '查看明细 ›')),
      open && h(Drawer, {
        rootClassName: 'ledger-grade-drawer', title: column.title, open,
        width: 'min(540px, 100vw)', onClose: () => setOpen(false),
      },
      h('div', { className: 'ledger-grade-student' }, h('strong', null, student.studentName),
        editCourses || h('span', null, '演示数据')),
      groups.length ? groups.map(group => h('section', { className: 'ledger-grade-group', key: group.key },
        h('h3', null, academic && group.context ? `${group.context} · ${group.label}` : group.label,
          academic && !group.enrolled && h('small', null, '未关联当前选课')),
        group.records.length ? group.records.map((entry, index) => h('div', { className: 'ledger-grade-record', key: index },
          h('div', null, h('span', null, labelFor(column, entry)), h('strong', null, scoreText(entry))),
          h('p', null, [entry.date, entry.detail].filter(Boolean).join(' · ')),
          entry.evidence && h('button', { type: 'button', className: 'ledger-grade-evidence', onClick: () => onEvidence({ ...entry, grade: scoreText(entry) }) }, entry.evidence.title),
        )) : h('p', { className: 'ledger-grade-label' }, !academic && group.enrolled ? '已报名 · 暂无成绩' : '暂无成绩')))
        : h('p', { className: 'ledger-grade-label' }, '暂无已记录的成绩。'),
      legacy && h('details', { className: 'ledger-grade-legacy' }, h('summary', null, '现有成绩记录与操作'), legacy()),
    ));
  };
}
