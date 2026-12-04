// Example worksheet: grade 6 ratios and rates. Shows every question type once; real worksheets use the types the
// user picked. Everything a student must not see (answer, accept, tol, solution, rubric, misconceptions) stays in
// this file; the build strips it from the student copy.
const WORKSHEET = {
  meta: {
    title: 'Ratios and Rates',
    subtitle: 'Equivalent ratios, unit rates and graphs',
    slug: 'ratios-and-rates-g6',
    grade: 6,                      // K, 1–12, or 'college'; sets type size, spacing and work space
    subject: 'math',
    topic: 'Ratios',
    difficulty: 'mixed',           // easy | on-level | challenge | mixed (easy → hard)
    mode: 'electronic',            // electronic (iPad + pencil PDF) | print (paper, full work space)
    minutes: 30,
    standards: ['6.RP.A.1', '6.RP.A.2', '6.RP.A.3'],
    objectives: ['Find equivalent ratios', 'Compute unit rates', 'Graph ratio tables'],
    directions: 'Show your work in the dotted boxes. Write fractions like **3/4**.',
  },
  sections: [
    {
      title: 'Part A · Equivalent ratios',
      questions: [
        {
          type: 'choice', skill: 'equivalent ratios', difficulty: 'easy',
          prompt: 'Which ratio is equivalent to $3:4$?',
          options: ['$6:8$', '$4:3$', '$6:7$', '$9:16$'],
          answer: 'A',
          solution: 'Multiply both parts by 2: $3 \\times 2 : 4 \\times 2 = 6:8$.',
          misconceptions: [
            { answer: 'B', why: 'reversed the order of the ratio', hint: 'Which quantity comes first in $3:4$?' },
            { answer: 'C', why: 'added 3 to both parts instead of multiplying', hint: 'Equivalent ratios multiply both parts by the same number.' },
            { answer: 'D', why: 'squared both parts', hint: 'Try multiplying both parts by the same number.' },
          ],
        },
        {
          type: 'multi', skill: 'equivalent ratios',
          prompt: 'Which ratios are equivalent to $2:5$?',
          options: ['$4:10$', '$5:2$', '$10:25$', '$3:6$'],
          answer: ['A', 'C'],
          points: 2,
          rubric: [{ pts: 1, desc: 'Chooses A ($4:10$)' }, { pts: 1, desc: 'Chooses C ($10:25$)' }, { pts: 0, desc: 'Take 1 point off for each wrong choice (B or D), down to 0' }],
          solution: '$4:10$ is $\\times 2$ and $10:25$ is $\\times 5$. $5:2$ is reversed; $3:6$ adds 1.',
        },
        {
          type: 'table', skill: 'ratio tables',
          prompt: 'A recipe uses 2 cups of flour for every 3 batches of cookies. Complete the table.',
          columns: ['Cups of flour', '2', '4', '6', '10'],
          rows: [['Batches', '3', { answer: 6 }, { answer: 9 }, { answer: 15 }]],
          points: 3,
          solution: 'Each extra 2 cups makes 3 more batches: 6, 9, 15.',
        },
        {
          type: 'plot', skill: 'graphing ratios',
          prompt: 'Plot the points $(2, 3)$, $(4, 6)$ and $(6, 9)$ from the table.',
          figure: { kind: 'coordPlane', xMin: 0, xMax: 10, yMin: 0, yMax: 15, xStep: 1, yStep: 1, labelEvery: 2, xLabel: 'Cups of flour', yLabel: 'Batches', width: 300, height: 225, equal: false },
          plot: { mode: 'points', max: 3, snap: 1 },
          answer: { points: [[2, 3], [4, 6], [6, 9]] },
          points: 3,
          solution: 'Each point pairs cups (x) with batches (y).',
        },
      ],
    },
    {
      title: 'Part B · Rates',
      questions: [
        {
          type: 'short', skill: 'unit rate',
          prompt: '4 notebooks cost \\$12. What is the cost of **one** notebook?',
          label: 'Answer: \\$', answer: 3, accept: ['3.00'], points: 2,
          rubric: [{ pts: 1, desc: 'Divides 12 by 4' }, { pts: 1, desc: 'Correct answer \\$3' }],
          solution: '$12 \\div 4 = 3$, so one notebook costs \\$3.',
          misconceptions: [{ answer: 48, why: 'multiplied instead of dividing', hint: 'Should one notebook cost more or less than four?' }],
        },
        {
          type: 'math', skill: 'expressions',
          prompt: 'Write an expression for the cost, in dollars, of $n$ notebooks.',
          answer: '3n', accept: ['3*n', 'n*3'], work: 'none',
          solution: 'Each notebook costs \\$3, so $n$ notebooks cost $3n$.',
        },
        {
          type: 'fill', skill: 'percent',
          prompt: 'Fill in the blanks.',
          text: '$15$ is {{}}% of $60$.   $\\frac{3}{4}$ = {{}} hundredths',
          answer: [25, 75], points: 2, work: 'S',
          solution: '$15 \\div 60 = 0.25 = 25\\%$; $\\frac34 = \\frac{75}{100}$.',
        },
        {
          type: 'plot', skill: 'fractions on a number line',
          prompt: 'Mark $\\frac{3}{4}$ on the number line.',
          figure: { kind: 'numberLine', min: 0, max: 1, denominator: 4, labels: 'ends' },
          answer: { points: [[0.75]] },
          solution: 'Split 0 to 1 into four equal parts and count three from 0.',
        },
        {
          type: 'match', skill: 'vocabulary',
          prompt: 'Match each word to its meaning.',
          left: ['ratio', 'rate', 'unit rate'],
          right: ['a rate for one unit, like \\$3 per notebook', 'a comparison of two quantities', 'a ratio of quantities with different units'],
          answer: ['B', 'C', 'A'], points: 3,
          solution: 'ratio — comparison; rate — different units; unit rate — per one.',
        },
      ],
    },
    {
      title: 'Part C · Show your thinking',
      questions: [
        {
          type: 'label', skill: 'tape diagrams',
          prompt: 'The tape diagram shows 20 students split boys : girls $= 2 : 3$. Write how many students one part stands for, then the totals.',
          figure: {
            // custom figures draw with d3 in px; label inputs sit at labels[].at (px, centre of the box)
            kind: 'custom', width: 520, height: 130,
            draw: (svg, d3, ctx) => {
              const g = svg.append('g'), w = 70;
              [['Boys', 2, 10], ['Girls', 3, 70]].forEach(([name, n, y]) => {
                ctx.label(g, 50, y + 22, name, { anchor: 'end' });
                for (let i = 0; i < n; i++) g.append('rect').attr('x', 60 + i * w).attr('y', y).attr('width', w).attr('height', 44)
                  .attr('fill', ctx.colors.light).attr('stroke', ctx.colors.ink).attr('stroke-width', 2);
                ctx.label(g, 300, y + 22, `total ${name.toLowerCase()} =`, { anchor: 'start' });
              });
            },
          },
          labels: [{ at: [95, 32], answer: 4, width: 3 }, { at: [95, 92], answer: 4, width: 3 }, { at: [470, 32], answer: 8, width: 3 }, { at: [470, 92], answer: 12, width: 3 }],
          points: 4,
          solution: '5 equal parts make 20, so each part is 4. Boys $= 2 \\times 4 = 8$, girls $= 3 \\times 4 = 12$.',
        },
        {
          prompt: 'Sam runs 3 miles in 27 minutes. Lee runs 5 miles in 40 minutes.',
          skill: 'comparing rates', difficulty: 'challenge',
          parts: [
            { prompt: "What is Sam's pace in minutes per mile?", type: 'short', answer: 9, unit: 'min per mile', work: 1.5, solution: '$27 \\div 3 = 9$' },
            { prompt: 'Who runs faster? Explain how you know.', type: 'short', lines: 2, answer: 'Lee, because Lee takes 8 minutes per mile and Sam takes 9.', points: 2, solution: "Lee's pace is $40 \\div 5 = 8$ min per mile, less than 9." },
          ],
          rubric: [{ pts: 1, desc: "a) Sam's pace 9 min/mile" }, { pts: 1, desc: "b) Finds Lee's pace (8 min/mile) or another fair comparison" }, { pts: 1, desc: 'b) Says Lee is faster with a reason' }],
          solution: 'Compare minutes per mile: Sam 9, Lee 8. Fewer minutes per mile is faster.',
        },
      ],
    },
  ],
};
