import React from 'react';
import PropTypes from 'prop-types';
import { Form, Card, InputNumber } from 'antd';
import { getWritingQuestion } from '../../utils/writing';
import './index.scss';

const ScoringPanel = ({ paperData = {} }) => {
    const question = getWritingQuestion(paperData.questionId);
    const studentAnswer = paperData.composition?.[0]?.studentAnswer || '';

    return (
        <div className="scoring-panel">
            <Card className="scoring-panel__essay" title={question.taskName}>
                <div className="scoring-panel__section">
                    <h3 className="scoring-panel__label">题目要求</h3>
                    <div className="scoring-panel__title-box">{question.title}</div>
                </div>
                <div className="scoring-panel__section">
                    <h3 className="scoring-panel__label">作文内容</h3>
                    <div className="scoring-panel__content" style={{ whiteSpace: 'pre-wrap' }}>
                        {studentAnswer || '暂无作答'}
                    </div>
                </div>
            </Card>
            <Card className="scoring-panel__score" title="考生信息与评分">
                <div className="scoring-panel__meta">
                    <div><strong>姓名：</strong>{paperData.studentName || '未知'}</div>
                    <div><strong>学号：</strong>{paperData.userName || '-'}</div>
                    <div><strong>试卷：</strong>{paperData.paperName || '-'}</div>
                    <div><strong>原评分：</strong>{paperData.score ?? '未评分'}</div>
                </div>
                <Form.Item
                    name="score"
                    label="评分（0–9）"
                    rules={[
                        { required: true, message: '请输入评分' },
                        { type: 'integer', min: 0, max: 9, message: '评分必须为 0–9 的整数' }
                    ]}
                >
                    <InputNumber min={0} max={9} step={1} style={{ width: '100%' }} />
                </Form.Item>
            </Card>
        </div>
    );
};

ScoringPanel.propTypes = { paperData: PropTypes.object };
export default ScoringPanel;
