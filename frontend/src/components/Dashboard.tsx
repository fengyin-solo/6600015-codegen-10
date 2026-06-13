import { useState, useEffect, useMemo, useRef } from 'react'
import { Layout, Tabs, Statistic, Row, Col, Card, Tag, Button, Input, Table, Drawer, Descriptions, Space, Progress, Select, Alert, Badge } from 'antd'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, AreaChart, Area, PieChart, Pie, Cell, Legend } from 'recharts'
import { useTaskStore } from '../store/tasks'
import { getSlaStatus, formatTimeRemaining, getSlaTimeRemaining } from '../store/tasks'
import type { Task, TaskStatus, TaskPriority, SlaStatus } from '../types'

const { Header, Content } = Layout

const STATUS_COLORS: Record<TaskStatus, string> = {
  pending: 'default', running: 'processing', success: 'success', failed: 'error', retry: 'warning'
}

const PRIORITY_COLORS: Record<TaskPriority, string> = {
  low: 'default', medium: 'blue', high: 'orange', urgent: 'red'
}

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: '低', medium: '中', high: '高', urgent: '紧急'
}

const SLA_COLORS: Record<SlaStatus, string> = {
  on_time: '#52c41a', warning: '#faad14', overdue: '#ff4d4f'
}

const SLA_LABELS: Record<SlaStatus, string> = {
  on_time: '按时', warning: '即将超时', overdue: '已超时'
}

export default function Dashboard() {
  const store = useTaskStore()
  const [newTaskName, setNewTaskName] = useState('')
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('medium')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [slaFilter, setSlaFilter] = useState<SlaStatus | 'all'>('all')
  const [activeTab, setActiveTab] = useState('metrics')
  const slaTableRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (activeTab === 'sla' && slaFilter === 'overdue' && slaTableRef.current) {
      setTimeout(() => {
        slaTableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 100)
    }
  }, [activeTab, slaFilter])

  const handleGoToSlaOverdue = () => {
    setSlaFilter('overdue')
    setActiveTab('sla')
  }

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const slaStats = useMemo(() => {
    const stats = { on_time: 0, warning: 0, overdue: 0 }
    store.tasks.forEach(t => {
      if (t.status === 'success' || t.status === 'failed') {
        stats.on_time++
      } else {
        stats[getSlaStatus(t, now)]++
      }
    })
    return stats
  }, [store.tasks, now])

  const pieData = useMemo(() => [
    { name: SLA_LABELS.on_time, value: slaStats.on_time, color: SLA_COLORS.on_time },
    { name: SLA_LABELS.warning, value: slaStats.warning, color: SLA_COLORS.warning },
    { name: SLA_LABELS.overdue, value: slaStats.overdue, color: SLA_COLORS.overdue },
  ], [slaStats])

  const filteredSlaTasks = useMemo(() => {
    return store.tasks
      .filter(t => slaFilter === 'all' || getSlaStatus(t, now) === slaFilter)
      .sort((a, b) => getSlaTimeRemaining(a, now) - getSlaTimeRemaining(b, now))
  }, [store.tasks, slaFilter, now])

  const taskColumns = [
    { title: 'ID', dataIndex: 'id', key: 'id', width: 100 },
    { title: '名称', dataIndex: 'name', key: 'name' },
    { title: '状态', dataIndex: 'status', key: 'status', render: (s: TaskStatus) => <Tag color={STATUS_COLORS[s]}>{s}</Tag> },
    { title: '优先级', key: 'priority', dataIndex: 'priority', width: 100, render: (p: TaskPriority) => <Tag color={PRIORITY_COLORS[p]}>{PRIORITY_LABELS[p]}</Tag> },
    { title: '节点', dataIndex: 'node', key: 'node' },
    { title: '重试', key: 'retries', render: (_: any, r: Task) => `${r.retries}/${r.maxRetries}` },
    { title: '耗时', key: 'duration', render: (_: any, r: Task) => r.duration ? `${(r.duration / 1000).toFixed(1)}s` : '-' },
    { title: '操作', key: 'actions', render: (_: any, r: Task) => (
      <Space>
        {r.status === 'failed' && <Button size="small" type="primary" onClick={() => store.retryTask(r.id)}>重试</Button>}
        {r.status === 'running' && <Button size="small" danger onClick={() => store.cancelTask(r.id)}>取消</Button>}
        <Button size="small" onClick={() => { store.selectTask(r); setDrawerOpen(true) }}>详情</Button>
      </Space>
    )},
  ]

  const slaColumns = [
    {
      title: 'ID', dataIndex: 'id', key: 'id', width: 100,
      render: (_: any, r: Task) => {
        const status = getSlaStatus(r, now)
        const isFinished = r.status === 'success' || r.status === 'failed'
        if (status === 'overdue' && !isFinished) {
          return <Badge status="error" text={r.id} />
        }
        return r.id
      }
    },
    { title: '名称', dataIndex: 'name', key: 'name' },
    {
      title: '优先级', key: 'priority', dataIndex: 'priority', width: 100,
      render: (p: TaskPriority) => <Tag color={PRIORITY_COLORS[p]}>{PRIORITY_LABELS[p]}</Tag>
    },
    {
      title: '状态', dataIndex: 'status', key: 'status', width: 100,
      render: (s: TaskStatus) => <Tag color={STATUS_COLORS[s]}>{s}</Tag>
    },
    {
      title: 'SLA状态', key: 'slaStatus', width: 110,
      render: (_: any, r: Task) => {
        const isFinished = r.status === 'success' || r.status === 'failed'
        const status = getSlaStatus(r, now)
        const color = SLA_COLORS[status]
        return (
          <Tag color={isFinished ? 'default' : color} style={{ fontWeight: isFinished ? 'normal' : 600 }}>
            {isFinished ? '已完成' : SLA_LABELS[status]}
          </Tag>
        )
      }
    },
    {
      title: '距离截止时间', key: 'remaining', width: 130,
      render: (_: any, r: Task) => {
        const isFinished = r.status === 'success' || r.status === 'failed'
        if (isFinished) return <span style={{ color: '#8c8c8c' }}>-</span>
        const remaining = getSlaTimeRemaining(r, now)
        const status = getSlaStatus(r, now)
        const color = SLA_COLORS[status]
        return (
          <span style={{ color, fontWeight: status === 'overdue' ? 700 : 500 }}>
            {formatTimeRemaining(remaining)}
          </span>
        )
      }
    },
    {
      title: '承诺时限进度', key: 'progress', width: 200,
      render: (_: any, r: Task) => {
        const isFinished = r.status === 'success' || r.status === 'failed'
        if (isFinished) {
          return <Progress percent={100} strokeColor="#52c41a" size="small" />
        }
        const total = r.slaDeadline - r.createdAt
        const elapsed = now - r.createdAt
        const percent = Math.min(Math.max((elapsed / total) * 100, 0), 100)
        const status = getSlaStatus(r, now)
        const strokeColor = SLA_COLORS[status]
        return (
          <Progress
            percent={Math.round(percent)}
            strokeColor={strokeColor}
            size="small"
            status={status === 'overdue' ? 'exception' : undefined}
          />
        )
      }
    },
    { title: '截止时间', key: 'deadline', width: 180, render: (_: any, r: Task) => new Date(r.slaDeadline).toLocaleString() },
    {
      title: '操作', key: 'actions', render: (_: any, r: Task) => (
        <Space>
          {r.status === 'failed' && <Button size="small" type="primary" onClick={() => store.retryTask(r.id)}>重试</Button>}
          {r.status === 'running' && <Button size="small" danger onClick={() => store.cancelTask(r.id)}>取消</Button>}
          <Button size="small" onClick={() => { store.selectTask(r); setDrawerOpen(true) }}>详情</Button>
        </Space>
      )
    },
  ]

  const successCount = store.tasks.filter(t => t.status === 'success').length
  const failedCount = store.tasks.filter(t => t.status === 'failed').length
  const runningCount = store.tasks.filter(t => t.status === 'running').length
  const overdueCount = slaStats.overdue

  const slaRowClassName = (record: Task) => {
    const status = getSlaStatus(record, now)
    const isFinished = record.status === 'success' || record.status === 'failed'
    if (isFinished) return ''
    if (status === 'overdue') return 'sla-overdue-row'
    if (status === 'warning') return 'sla-warning-row'
    return ''
  }

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <style>{`
        .sla-overdue-row > td {
          background-color: rgba(255, 77, 79, 0.15) !important;
        }
        .sla-overdue-row:hover > td {
          background-color: rgba(255, 77, 79, 0.25) !important;
        }
        .sla-warning-row > td {
          background-color: rgba(250, 173, 20, 0.12) !important;
        }
        .sla-warning-row:hover > td {
          background-color: rgba(250, 173, 20, 0.22) !important;
        }
      `}</style>
      <Header style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <h1 style={{ color: 'white', margin: 0, fontSize: 18 }}>🔧 分布式任务调度与监控平台</h1>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
          <Input placeholder="任务名称" value={newTaskName} onChange={e => setNewTaskName(e.target.value)} style={{ width: 160 }} />
          <Select
            value={newTaskPriority}
            onChange={setNewTaskPriority}
            style={{ width: 100 }}
            options={[
              { value: 'low', label: PRIORITY_LABELS.low },
              { value: 'medium', label: PRIORITY_LABELS.medium },
              { value: 'high', label: PRIORITY_LABELS.high },
              { value: 'urgent', label: PRIORITY_LABELS.urgent },
            ]}
          />
          <Button type="primary" onClick={() => { if (newTaskName) { store.addTask(newTaskName, newTaskPriority); setNewTaskName('') } }}>
            添加任务
          </Button>
        </div>
      </Header>
      <Content style={{ padding: 16 }}>
        {overdueCount > 0 && (
          <Alert
            message={`⚠️ 当前有 ${overdueCount} 个任务已超过SLA承诺时限！`}
            type="error"
            showIcon
            style={{ marginBottom: 16 }}
            action={
              <Button size="small" danger type="primary" onClick={handleGoToSlaOverdue}>
                查看SLA看板
              </Button>
            }
          />
        )}

        {/* Stats */}
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col span={6}><Card><Statistic title="总任务" value={store.tasks.length} /></Card></Col>
          <Col span={6}><Card><Statistic title="运行中" value={runningCount} valueStyle={{ color: '#1890ff' }} /></Card></Col>
          <Col span={6}><Card><Statistic title="成功" value={successCount} valueStyle={{ color: '#52c41a' }} /></Card></Col>
          <Col span={6}><Card><Statistic
            title="SLA超时"
            value={overdueCount}
            valueStyle={{ color: overdueCount > 0 ? '#ff4d4f' : undefined }}
            prefix={<Badge status={overdueCount > 0 ? 'error' : 'success'} />}
          /></Card></Col>
        </Row>

        <Tabs activeKey={activeTab} onChange={setActiveTab} items={[
          { key: 'metrics', label: '监控指标', children: (
            <Row gutter={16}>
              <Col span={12}>
                <Card title="运行中任务数">
                  <ResponsiveContainer width="100%" height={200}>
                    <AreaChart data={store.metrics}>
                      <XAxis dataKey="time" tickFormatter={t => new Date(t).toLocaleTimeString()} fontSize={10} />
                      <YAxis fontSize={10} />
                      <Tooltip labelFormatter={t => new Date(t as number).toLocaleString()} />
                      <Area type="monotone" dataKey="runningTasks" stroke="#1890ff" fill="#1890ff" fillOpacity={0.3} />
                    </AreaChart>
                  </ResponsiveContainer>
                </Card>
              </Col>
              <Col span={12}>
                <Card title="成功率 %">
                  <ResponsiveContainer width="100%" height={200}>
                    <LineChart data={store.metrics}>
                      <XAxis dataKey="time" tickFormatter={t => new Date(t).toLocaleTimeString()} fontSize={10} />
                      <YAxis domain={[0, 100]} fontSize={10} />
                      <Tooltip labelFormatter={t => new Date(t as number).toLocaleString()} />
                      <Line type="monotone" dataKey="successRate" stroke="#52c41a" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </Card>
              </Col>
              <Col span={24} style={{ marginTop: 16 }}>
                <Card title="平均延迟 (ms)">
                  <ResponsiveContainer width="100%" height={150}>
                    <AreaChart data={store.metrics}>
                      <XAxis dataKey="time" tickFormatter={t => new Date(t).toLocaleTimeString()} fontSize={10} />
                      <YAxis fontSize={10} />
                      <Tooltip />
                      <Area type="monotone" dataKey="avgLatency" stroke="#faad14" fill="#faad14" fillOpacity={0.2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </Card>
              </Col>
            </Row>
          )},
          { key: 'sla', label: <span>⏰ SLA看板 {overdueCount > 0 && <Badge count={overdueCount} style={{ backgroundColor: '#ff4d4f' }} />}</span>, children: (
            <>
              <Row gutter={16} style={{ marginBottom: 16 }}>
                <Col span={8}>
                  <Card>
                    <Statistic
                      title="按时任务"
                      value={slaStats.on_time}
                      valueStyle={{ color: SLA_COLORS.on_time }}
                      prefix={<Badge status="success" />}
                    />
                  </Card>
                </Col>
                <Col span={8}>
                  <Card>
                    <Statistic
                      title="即将超时"
                      value={slaStats.warning}
                      valueStyle={{ color: SLA_COLORS.warning }}
                      prefix={<Badge status="warning" />}
                    />
                  </Card>
                </Col>
                <Col span={8}>
                  <Card>
                    <Statistic
                      title="已超时"
                      value={slaStats.overdue}
                      valueStyle={{ color: SLA_COLORS.overdue }}
                      prefix={<Badge status="error" />}
                    />
                  </Card>
                </Col>
              </Row>
              <Row gutter={16} style={{ marginBottom: 16 }}>
                <Col span={10}>
                  <Card title="SLA状态分布">
                    <ResponsiveContainer width="100%" height={220}>
                      <PieChart>
                        <Pie
                          data={pieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={70}
                          label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                        >
                          {pieData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Legend />
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </Card>
                </Col>
                <Col span={14}>
                  <Card title="SLA等级说明">
                    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                      {(['urgent', 'high', 'medium', 'low'] as TaskPriority[]).map(p => (
                        <Space key={p} align="start">
                          <Tag color={PRIORITY_COLORS[p]}>{PRIORITY_LABELS[p]}优先级</Tag>
                          <span style={{ color: '#bfbfbf' }}>→</span>
                          <span>SLA承诺时限：{p === 'urgent' ? '10分钟' : p === 'high' ? '30分钟' : p === 'medium' ? '60分钟' : '120分钟'}</span>
                        </Space>
                      ))}
                      <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #303030' }}>
                        <Space>
                          <Tag color="green">按时</Tag>
                          <span>剩余时间充足</span>
                          <Tag color="gold">即将超时</Tag>
                          <span>剩余不足10分钟</span>
                          <Tag color="red">已超时</Tag>
                          <span>超过承诺时限</span>
                        </Space>
                      </div>
                    </Space>
                  </Card>
                </Col>
              </Row>
              <Card
                ref={slaTableRef}
                title="SLA任务清单（按剩余时间排序）"
                extra={
                  <Select
                    value={slaFilter}
                    onChange={setSlaFilter}
                    style={{ width: 150 }}
                    options={[
                      { value: 'all', label: '全部任务' },
                      { value: 'on_time', label: '按时任务' },
                      { value: 'warning', label: '即将超时' },
                      { value: 'overdue', label: '已超时' },
                    ]}
                  />
                }
              >
                <Table
                  dataSource={filteredSlaTasks}
                  columns={slaColumns}
                  rowKey="id"
                  size="small"
                  pagination={{ pageSize: 10 }}
                  rowClassName={slaRowClassName}
                />
              </Card>
            </>
          )},
          { key: 'tasks', label: '任务列表', children: (
            <Table dataSource={store.tasks} columns={taskColumns} rowKey="id" size="small" pagination={{ pageSize: 10 }} />
          )},
          { key: 'nodes', label: '集群节点', children: (
            <Row gutter={16}>
              {store.nodes.map(node => (
                <Col span={8} key={node.id} style={{ marginBottom: 16 }}>
                  <Card title={<span>{node.type === 'scheduler' ? '🎯' : '⚙️'} {node.name}</span>}
                    extra={<Tag color={node.status === 'online' ? 'green' : node.status === 'overloaded' ? 'orange' : 'red'}>{node.status}</Tag>}>
                    <Progress percent={Math.round(node.cpu)} strokeColor={node.cpu > 80 ? '#ff4d4f' : '#1890ff'} format={v => `CPU ${v}%`} />
                    <Progress percent={Math.round(node.memory)} strokeColor={node.memory > 80 ? '#ff4d4f' : '#52c41a'} format={v => `MEM ${v}%`} />
                    <div style={{ marginTop: 8, fontSize: 12, color: '#888' }}>
                      任务数: {node.tasks} | 运行时间: {Math.floor(node.uptime / 3600)}h
                    </div>
                  </Card>
                </Col>
              ))}
            </Row>
          )},
        ]} />

        {/* Task Detail Drawer */}
        <Drawer title="任务详情" open={drawerOpen} onClose={() => setDrawerOpen(false)} width={520}>
          {store.selectedTask && (
            <>
              <Descriptions column={1} bordered size="small">
                <Descriptions.Item label="ID">{store.selectedTask.id}</Descriptions.Item>
                <Descriptions.Item label="名称">{store.selectedTask.name}</Descriptions.Item>
                <Descriptions.Item label="状态"><Tag color={STATUS_COLORS[store.selectedTask.status]}>{store.selectedTask.status}</Tag></Descriptions.Item>
                <Descriptions.Item label="优先级"><Tag color={PRIORITY_COLORS[store.selectedTask.priority]}>{PRIORITY_LABELS[store.selectedTask.priority]}</Tag></Descriptions.Item>
                <Descriptions.Item label="SLA截止时间">{new Date(store.selectedTask.slaDeadline).toLocaleString()}</Descriptions.Item>
                <Descriptions.Item label="剩余时间">
                  {(() => {
                    const t = store.selectedTask
                    const isFinished = t.status === 'success' || t.status === 'failed'
                    if (isFinished) return <span style={{ color: '#8c8c8c' }}>-</span>
                    const remaining = getSlaTimeRemaining(t, now)
                    const status = getSlaStatus(t, now)
                    return <span style={{ color: SLA_COLORS[status], fontWeight: status === 'overdue' ? 700 : 500 }}>{formatTimeRemaining(remaining)}</span>
                  })()}
                </Descriptions.Item>
                <Descriptions.Item label="执行节点">{store.selectedTask.node}</Descriptions.Item>
                <Descriptions.Item label="重试次数">{store.selectedTask.retries}/{store.selectedTask.maxRetries}</Descriptions.Item>
                <Descriptions.Item label="创建时间">{new Date(store.selectedTask.createdAt).toLocaleString()}</Descriptions.Item>
                <Descriptions.Item label="耗时">{store.selectedTask.duration ? `${(store.selectedTask.duration / 1000).toFixed(1)}s` : '-'}</Descriptions.Item>
              </Descriptions>
              <h4 style={{ marginTop: 16 }}>执行日志</h4>
              <pre style={{ background: '#1f1f1f', padding: 12, borderRadius: 8, fontSize: 12, maxHeight: 300, overflow: 'auto' }}>
                {store.selectedTask.logs.join('\n')}
              </pre>
            </>
          )}
        </Drawer>
      </Content>
    </Layout>
  )
}
