import React, { useState, useEffect, useCallback, useRef } from 'react';
import { getEssayListFromServer, getJudgeStatsFromServer } from '../../store/tasks';
import { Alert, Button, Form, Spin, message } from 'antd';
import { LeftOutlined } from '@ant-design/icons';
import ScoringPanel from '../../components/ScoringPanel';
import EvaluationPanel from '../../components/EvaluationPanel';
import { submitEssayGrade } from '../../utils/exam';
import { validateWritingGrade } from '../../utils/writing';
import { isAuthError, getToken } from '../../utils';
import TaskTable from '../../components/Table/index.js';
import { useDispatch, useSelector } from 'react-redux';
import './index.scss';

const Evaluation = () => {
  const [form] = Form.useForm();
  const [papers, setPapers] = useState([]);
  const [currentPaper, setCurrentPaper] = useState(null);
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
      form.setFieldsValue({ score: currentPaper.score ?? undefined, comment: currentPaper.review || '' });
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
    dispatch(getEssayListFromServer(userId, pageState, pageSize, searchFilters))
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
          composition: [{ questionId: item.questionId, studentAnswer: item.composition, score: item.score }]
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
    let grade;
    try {
      grade = validateWritingGrade(values.score, values.comment);
    } catch (error) {
      message.warning(error.message);
      return;
    }
    submitting.current = true;
    setGradeLoading(true);
    try {
      await dispatch(submitEssayGrade(currentPaper.id, grade.score, grade.review));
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
            <Form form={form} onFinish={handleGradeSubmit} layout="vertical" disabled={gradeLoading}>
              <div className="evaluation-page__grade-panel"><ScoringPanel paperData={currentPaper} /></div>
              <div className="evaluation-page__grade-panel">
                <EvaluationPanel isEditingMode={isEditingMode} paperData={currentPaper} loading={gradeLoading} />
              </div>
            </Form>
          </div>
        )}
      </div>
    </Spin>
  );
};

export default Evaluation;
