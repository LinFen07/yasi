import React, { useState, useEffect, useCallback, useRef } from 'react';
import { getJudgeStatsFromServer } from '../../store/tasks';
import { Alert, Button, Form, Spin, message } from 'antd';
import { LeftOutlined } from '@ant-design/icons';
import ScoringPanel from '../../components/ScoringPanel';
import EvaluationPanel from '../../components/EvaluationPanel';
import { getWritingPart, validateWritingGrade } from '../../utils/writing';
import { isAuthError, getToken } from '../../utils';
import { request } from '../../utils/request';
import TaskTable from '../../components/Table/index.js';
import { useDispatch, useSelector } from 'react-redux';
import './index.scss';

const Evaluation = () => {
  const [form] = Form.useForm();
  const [papers, setPapers] = useState([]);
  const [currentPaper, setCurrentPaper] = useState(null);
  const [activeEssay, setActiveEssay] = useState(0);
  const [viewMode, setViewMode] = useState('list');
  const [gradeLoading, setGradeLoading] = useState(false);
  const submitting = useRef(false);
  const [essayLoading, setEssayLoading] = useState(false);
  const [refreshFlag, setRefreshFlag] = useState(false);
  const [isEditingMode, setIsEditingMode] = useState(false);
  const [pageState, setPageState] = useState(1);
  const pageSize = 10;
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState(null);
  const [listError, setListError] = useState('');
  const [statsError, setStatsError] = useState('');
  const [searchFilters, setSearchFilters] = useState({ paperName: '', studentName: '', status: '' });
  const dispatch = useDispatch();
  const { userInfo } = useSelector(state => state.user);
  const userId = userInfo?.id || userInfo?.userId || localStorage.getItem('userId');

  useEffect(() => {
    if (viewMode === 'grade' && currentPaper) {
      const grades = {};
      currentPaper.essays.forEach(essay => { grades[`e${essay.id}`] = { score: essay.score ?? undefined, comment: essay.review || '' }; });
      form.setFieldsValue({ grades });
      setActiveEssay(0);
    }
  }, [viewMode, currentPaper, form]);

  const handleSearch = useCallback((paperName, studentName, status) => {
    setPageState(1);
    setSearchFilters({ paperName: paperName || '', studentName: studentName || '', status: status || '' });
  }, []);

  useEffect(() => {
    if (!getToken() || !userId) return undefined;
    let cancelled = false;
    setEssayLoading(true);
    setListError('');
    const params = { pageNow: pageState, pageSize };
    if (searchFilters.paperName.trim()) params.paperName = searchFilters.paperName.trim();
    if (searchFilters.studentName.trim()) params.studentName = searchFilters.studentName.trim();
    if (searchFilters.status) params.status = searchFilters.status;
    request.get('/api/teacher/exam/paper/writing-papers', { params })
      .then(({ data }) => {
        if (data.code !== 1 || !data.response) throw new Error(data.message || '获取作文列表失败');
        return { total: data.response.counts, dataList: data.response.items };
      })
      .then(result => {
        if (cancelled || !result) return;
        const lastPage = Math.max(1, Math.ceil(result.total / pageSize));
        if (pageState > lastPage) {
          setPageState(lastPage);
          return;
        }
        setTotal(result.total);
        setPapers(result.dataList.map(item => ({
          ...item,
          paperName: item.paperTitle,
          studentName: item.realName || item.userName || '',
          status: item.graded ? '已阅' : '未阅'
        })));
      })
      .catch(error => {
        if (cancelled || isAuthError(error) || !getToken()) return;
        setPapers([]);
        setTotal(0);
        setListError(error.message || '获取作文列表失败');
      })
      .finally(() => { if (!cancelled) setEssayLoading(false); });
    return () => { cancelled = true; };
  }, [dispatch, userId, pageState, pageSize, refreshFlag, searchFilters]);

  useEffect(() => {
    if (!getToken() || !userId) return undefined;
    let cancelled = false;
    setStatsError('');
    dispatch(getJudgeStatsFromServer(userId))
      .then(result => { if (!cancelled && result) setStats(result); })
      .catch(error => {
        if (cancelled || isAuthError(error) || !getToken()) return;
        setStats(null);
        setStatsError(error.message || '获取评阅统计失败');
      });
    return () => { cancelled = true; };
  }, [dispatch, userId, refreshFlag]);

  const handleGradeSubmit = async (values) => {
    if (submitting.current || !currentPaper) return;
    let grades;
    try {
      grades = currentPaper.essays.map(essay => ({ id: essay.id, ...validateWritingGrade(values.grades?.[`e${essay.id}`]?.score, values.grades?.[`e${essay.id}`]?.comment) }));
    } catch (error) {
      message.warning(error.message);
      return;
    }
    submitting.current = true;
    setGradeLoading(true);
    try {
      const { data } = await request.put('/api/teacher/exam/paper/writing-papers/grades', { studentId: currentPaper.studentId, paperId: currentPaper.paperId, grades });
      if (data.code !== 1 || data.response !== true) throw new Error(data.message || '提交失败');
      message.success(isEditingMode ? '评价修改成功' : '评价提交成功');
      setViewMode('list');
      setCurrentPaper(null);
      form.resetFields();
      setIsEditingMode(false);
      setRefreshFlag(prev => !prev);
    } catch (error) {
      if (!isAuthError(error)) message.error(`${isEditingMode ? '修改' : '提交'}失败：${error.message}`);
    } finally {
      submitting.current = false;
      setGradeLoading(false);
    }
  };

  return (
    <Spin spinning={essayLoading}>
      <div className="evaluation-page">
        {viewMode === 'list' && (
          <>
            <div className="evaluation-page__header">
              <div>
                <h1 className="evaluation-page__title">试卷批阅</h1>
                <p className="evaluation-page__desc">查看并评阅考生提交的模考作文</p>
              </div>
              <div className="evaluation-page__stats">
                <span className="evaluation-page__stat">总作文 <strong>{stats?.total ?? '—'}</strong></span>
                <span className="evaluation-page__stat evaluation-page__stat--graded">已批阅数量 <strong>{stats?.graded ?? '—'}</strong></span>
                <span className="evaluation-page__stat evaluation-page__stat--pending">待评阅 <strong>{stats?.pending ?? '—'}</strong></span>
              </div>
            </div>
            {statsError && <Alert type="warning" showIcon message={statsError} />}
            {listError && <Alert type="error" showIcon message={listError} />}
            {(listError || statsError) && <Button onClick={() => setRefreshFlag(prev => !prev)}>重新加载</Button>}
            {!userId && <Alert type="warning" showIcon message="未获取到教师信息，请重新登录" />}
            <div className="evaluation-page__panel">
              <TaskTable
                papers={papers}
                paperName={[]}
                handleChange={setPageState}
                pageNow={pageState}
                pageSize={pageSize}
                total={total}
                onSearch={handleSearch}
                setEssayLoading={setEssayLoading}
                setCurrentPaper={setCurrentPaper}
                setViewMode={setViewMode}
                setIsEditingMode={setIsEditingMode}
              />
            </div>
          </>
        )}
        {viewMode === 'grade' && currentPaper && (
          <div className="evaluation-page__grade">
            <Button className="evaluation-page__back" icon={<LeftOutlined />} disabled={gradeLoading} onClick={() => setViewMode('list')}>
              返回列表
            </Button>
            <div className="evaluation-page__paper-heading"><strong>{currentPaper.studentName}</strong><span>{currentPaper.paperName}</span></div>
            <div className="evaluation-page__tabs" role="tablist" aria-label="作文切换">
              {currentPaper.essays.map((essay, index) => <button key={essay.id} type="button" role="tab" aria-selected={activeEssay === index} className={activeEssay === index ? 'is-active' : ''} onClick={() => setActiveEssay(index)}>
                作文{getWritingPart(essay, index)}<small>{essay.score != null && essay.review?.trim() ? '已评阅' : '待评阅'}</small>
              </button>)}
            </div>
            {currentPaper.essays.length === 1 && <Alert type="info" showIcon message="目前只收到一篇作文" />}
            <Form form={form} onFinish={handleGradeSubmit} onFinishFailed={({ errorFields }) => {
              const id = errorFields[0]?.name?.[1];
              const index = currentPaper.essays.findIndex(essay => `e${essay.id}` === id);
              if (index >= 0) setActiveEssay(index);
            }} layout="vertical" disabled={gradeLoading}>
              {currentPaper.essays.map((essay, index) => {
                const paperData = { ...currentPaper, ...essay, userName: currentPaper.userName, composition: [{ studentAnswer: essay.composition }] };
                return <div key={essay.id} style={{ display: activeEssay === index ? 'block' : 'none' }}>
                  <div className="evaluation-page__grade-panel"><ScoringPanel paperData={paperData} fieldName={['grades', `e${essay.id}`, 'score']} /></div>
                  <div className="evaluation-page__grade-panel"><EvaluationPanel isEditingMode={isEditingMode} paperData={paperData} fieldName={['grades', `e${essay.id}`, 'comment']} showSubmit={false} /></div>
                </div>;
              })}
              <div className="evaluation-page__actions">
                {activeEssay < currentPaper.essays.length - 1 && <Button onClick={() => setActiveEssay(activeEssay + 1)}>下一篇</Button>}
                <Button type="primary" htmlType="submit" loading={gradeLoading}>提交评阅</Button>
              </div>
            </Form>
          </div>
        )}
      </div>
    </Spin>
  );
};

export default Evaluation;
