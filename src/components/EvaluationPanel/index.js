import React from 'react';
import PropTypes from 'prop-types';
import { Form, Card, Button, Input } from 'antd';
import './index.scss';

const EvaluationPanel = ({ isEditingMode = false, paperData = {}, loading = false }) => (
    <div className="evaluation-panel">
        <Card title={isEditingMode ? '修改评价' : '撰写评价'} className="evaluation-panel__card">
            <div className="evaluation-panel__original">
                <strong>原评价：</strong>
                <div className="evaluation-panel__original-content" style={{ whiteSpace: 'pre-wrap' }}>
                    {paperData.review || '未评价'}
                </div>
            </div>
            <Form.Item
                name="comment"
                label="评语"
                rules={[{ required: true, whitespace: true, message: '评语不能为空，否则不算已评阅' }]}
            >
                <Input.TextArea rows={8} placeholder="请输入对作文的评价..." />
            </Form.Item>
            <div className="evaluation-panel__actions">
                <Button type="primary" htmlType="submit" size="large" loading={loading}>
                    {isEditingMode ? '保存修改' : '提交评价'}
                </Button>
            </div>
        </Card>
    </div>
);

EvaluationPanel.propTypes = {
    isEditingMode: PropTypes.bool,
    paperData: PropTypes.object,
    loading: PropTypes.bool
};
export default EvaluationPanel;
