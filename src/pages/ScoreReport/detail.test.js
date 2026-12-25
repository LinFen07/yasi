import React from 'react';
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import Detail from './detail';
import { readAnswerReport } from '../../utils/scoreReport';

jest.mock('../../utils/scoreReport', () => ({ readAnswerReport: jest.fn() }));
jest.mock('react-router-dom', () => ({
  useParams: () => ({ id: '7' }),
  useNavigate: () => jest.fn(),
  useLocation: () => ({ state: null }),
}), { virtual: true });

const essays = [
  { id: 1, taskName: 'Task 1', score: 0, review: '需要改进\n保留换行', composition: 'First line\n<img src=x onerror=alert(1)>', available: true },
  { id: 2, taskName: 'Task 2', score: null, review: null, composition: 'Second essay', available: true },
];
const report = { items: [], articles: essays, moduleScores: null, paperInfo: { name: '测试试卷' } };

beforeAll(() => {
  configure({ asyncUtilTimeout: 5000 });
  window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  window.getComputedStyle = ((original) => (element) => original(element))(window.getComputedStyle);
});
beforeEach(() => { jest.resetAllMocks(); readAnswerReport.mockResolvedValue(report); });

function renderPage() {
  return render(<Detail />);
}

test('writing-only report shows both essays, zero grade, pending state, review and literal original text', async () => {
  const { container } = renderPage();
  expect(await screen.findByText('Task 1')).toBeInTheDocument();
  expect(screen.getByText('Task 2')).toBeInTheDocument();
  expect(screen.getByText('0 分')).toBeInTheDocument();
  expect(screen.getByText('已评阅')).toBeInTheDocument();
  expect(screen.getByText('待评阅')).toBeInTheDocument();
  expect(container.querySelector('.report-writing-composition').textContent).toBe(essays[0].composition);
  expect(container.querySelector('.report-writing-composition img')).toBeNull();
  expect(container.querySelector('.report-writing-review').textContent).toBe(essays[0].review);
  expect(screen.getByText('测试试卷')).toBeInTheDocument();
  expect(screen.getByText(/写作总分暂未提供/)).toBeInTheDocument();
});

test('refresh reads the updated grade instead of retaining a cached grade', async () => {
  renderPage();
  await screen.findByText('0 分');
  readAnswerReport.mockResolvedValue({ ...report, articles: [{ ...essays[0], score: 6, review: '最新评语' }] });
  fireEvent.click(screen.getByRole('button', { name: /刷新报告/ }));
  expect(await screen.findByText('6 分')).toBeInTheDocument();
  expect(screen.getByText('最新评语')).toBeInTheDocument();
  expect(readAnswerReport).toHaveBeenCalledTimes(2);
});

test('missing essay is shown without assuming a grading assignment or zero score', async () => {
  readAnswerReport.mockResolvedValue({ ...report, articles: [{ id: 1, taskName: 'Task 1', available: false, score: null }] });
  renderPage();
  expect(await screen.findByText('暂无可查看记录')).toBeInTheDocument();
  expect(screen.getByText(/未返回本篇作文记录，请确认学生已提交/)).toBeInTheDocument();
  expect(screen.queryByText('0 分')).not.toBeInTheDocument();
});

test('writing failure keeps listening and reading accessible', async () => {
  readAnswerReport.mockResolvedValue({ ...report, items: [{ id: 9, moduleType: 1, questionType: 1, studentAnswer: 'A', correctAnswer: 'A', isCorrect: 1, score: 1 }], writingError: '作文成绩加载失败，请点击刷新报告重试' });
  renderPage();
  await screen.findByRole('tab', { name: /听力/ });
  fireEvent.click(screen.getByRole('tab', { name: /作文/ }));
  expect(await screen.findByText('作文成绩加载失败，请点击刷新报告重试')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: /听力/ }));
  expect(screen.getByText('考生答案')).toBeVisible();
  expect(screen.getByRole('tab', { name: /阅读/ })).toBeInTheDocument();
});

test('report errors show failure and allow retry', async () => {
  readAnswerReport.mockRejectedValue(new Error('offline'));
  renderPage();
  expect(await screen.findByText('成绩加载失败，请稍后重新打开该成绩报告')).toBeInTheDocument();
  readAnswerReport.mockResolvedValue(report);
  fireEvent.click(screen.getByRole('button', { name: /刷新报告/ }));
  expect(await screen.findByText('Task 1')).toBeInTheDocument();
});

test('unmount ignores a late report response', async () => {
  let resolve;
  readAnswerReport.mockReturnValue(new Promise((done) => { resolve = done; }));
  const view = renderPage();
  view.unmount();
  resolve(report);
  await waitFor(() => expect(screen.queryByText('Task 1')).not.toBeInTheDocument());
});
