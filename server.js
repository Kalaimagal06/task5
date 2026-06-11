const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3005;
const DATA_FILE = path.join(__dirname, 'data', 'tasks.json');

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Request logging middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// In-memory caching for serverless environments (e.g. Vercel)
let inMemoryTasks = null;

// Helper function to read tasks from JSON file
function readTasks() {
  if (inMemoryTasks !== null) {
    return inMemoryTasks;
  }
  try {
    if (!fs.existsSync(DATA_FILE)) {
      // Ensure directory and file exist
      fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
      fs.writeFileSync(DATA_FILE, JSON.stringify([], null, 2));
      inMemoryTasks = [];
      return [];
    }
    const data = fs.readFileSync(DATA_FILE, 'utf8');
    inMemoryTasks = JSON.parse(data || '[]');
    return inMemoryTasks;
  } catch (error) {
    console.error('Error reading task data, falling back to empty memory store:', error);
    inMemoryTasks = [];
    return [];
  }
}

// Helper function to write tasks to JSON file
function writeTasks(tasks) {
  inMemoryTasks = tasks;
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(tasks, null, 2), 'utf8');
    return true;
  } catch (error) {
    console.warn('Warning: Failed to write to file storage (read-only filesystem). Saving in-memory instead.', error);
    return true; // Return true as state is cached in RAM
  }
}

// RESTful API Routes

// 1. GET /api/tasks - Retrieve tasks (supports status, priority, and search filtering)
app.get('/api/tasks', (req, res) => {
  let tasks = readTasks();
  const { status, priority, search } = req.query;

  if (status) {
    tasks = tasks.filter(t => t.status === status);
  }
  if (priority) {
    tasks = tasks.filter(t => t.priority === priority);
  }
  if (search) {
    const query = search.toLowerCase();
    tasks = tasks.filter(t => 
      (t.title && t.title.toLowerCase().includes(query)) || 
      (t.description && t.description.toLowerCase().includes(query))
    );
  }

  res.json(tasks);
});

// 2. GET /api/tasks/:id - Retrieve a single task by ID
app.get('/api/tasks/:id', (req, res) => {
  const tasks = readTasks();
  const task = tasks.find(t => t.id === req.params.id);

  if (!task) {
    return res.status(404).json({ error: 'Task not found' });
  }

  res.json(task);
});

// 3. POST /api/tasks - Create a new task
app.post('/api/tasks', (req, res) => {
  const { title, description, status, priority, dueDate } = req.body;

  // Simple validation
  if (!title || typeof title !== 'string' || title.trim() === '') {
    return res.status(400).json({ error: 'Title is required and must be a valid string' });
  }

  const tasks = readTasks();
  
  const newTask = {
    id: `task-${Date.now()}`,
    title: title.trim(),
    description: description ? description.trim() : '',
    status: status || 'todo',
    priority: priority || 'medium',
    dueDate: dueDate || '',
    createdAt: new Date().toISOString()
  };

  tasks.push(newTask);
  
  if (writeTasks(tasks)) {
    res.status(201).json(newTask);
  } else {
    res.status(500).json({ error: 'Failed to write task to storage' });
  }
});

// 4. PUT /api/tasks/:id - Update an existing task
app.put('/api/tasks/:id', (req, res) => {
  const { title, description, status, priority, dueDate } = req.body;
  const tasks = readTasks();
  const taskIndex = tasks.findIndex(t => t.id === req.params.id);

  if (taskIndex === -1) {
    return res.status(404).json({ error: 'Task not found' });
  }

  // If title is explicitly provided in body, validate it
  if (title !== undefined && (typeof title !== 'string' || title.trim() === '')) {
    return res.status(400).json({ error: 'Title must be a valid non-empty string' });
  }

  const existingTask = tasks[taskIndex];
  
  // Merge changes
  const updatedTask = {
    ...existingTask,
    title: title !== undefined ? title.trim() : existingTask.title,
    description: description !== undefined ? description.trim() : existingTask.description,
    status: status !== undefined ? status : existingTask.status,
    priority: priority !== undefined ? priority : existingTask.priority,
    dueDate: dueDate !== undefined ? dueDate : existingTask.dueDate
  };

  tasks[taskIndex] = updatedTask;

  if (writeTasks(tasks)) {
    res.json(updatedTask);
  } else {
    res.status(500).json({ error: 'Failed to write task update to storage' });
  }
});

// 5. DELETE /api/tasks/:id - Delete a task
app.delete('/api/tasks/:id', (req, res) => {
  const tasks = readTasks();
  const taskIndex = tasks.findIndex(t => t.id === req.params.id);

  if (taskIndex === -1) {
    return res.status(404).json({ error: 'Task not found' });
  }

  const deletedTask = tasks.splice(taskIndex, 1)[0];

  if (writeTasks(tasks)) {
    res.json({ message: 'Task deleted successfully', task: deletedTask });
  } else {
    res.status(500).json({ error: 'Failed to delete task from storage' });
  }
});

// 6. POST /api/tasks/reset - Reset task database to initial mock data
app.post('/api/tasks/reset', (req, res) => {
  const initialTasks = [
    {
      id: "task-1",
      title: "Set up project repository",
      description: "Initialize the Git repository, configure .gitignore, and set up the package.json and project workspace files.",
      status: "done",
      priority: "high",
      dueDate: new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0],
      createdAt: new Date(Date.now() - 86400000 * 2).toISOString()
    },
    {
      id: "task-2",
      title: "Design RESTful API",
      description: "Design endpoints for handling CRUD operations on tasks. Setup Express routes, body-parser, and CORS middleware.",
      status: "in_progress",
      priority: "medium",
      dueDate: new Date(Date.now() + 86400000 * 4).toISOString().split('T')[0],
      createdAt: new Date(Date.now() - 86400000).toISOString()
    },
    {
      id: "task-3",
      title: "Create Glassmorphic UI layout",
      description: "Implement a gorgeous dark/light mode dashboard interface with a custom font, grid layouts, and interactive task cards.",
      status: "todo",
      priority: "high",
      dueDate: new Date(Date.now() + 86400000 * 7).toISOString().split('T')[0],
      createdAt: new Date().toISOString()
    },
    {
      id: "task-4",
      title: "Conduct user testing",
      description: "Gather feedback from stakeholders on the task dashboard transitions, accessibility, and micro-interactions.",
      status: "todo",
      priority: "low",
      dueDate: new Date(Date.now() + 86400000 * 12).toISOString().split('T')[0],
      createdAt: new Date().toISOString()
    }
  ];

  if (writeTasks(initialTasks)) {
    res.json({ message: 'Database reset successful', tasks: initialTasks });
  } else {
    res.status(500).json({ error: 'Failed to reset database' });
  }
});

// 7. POST /api/tasks/clear - Clear all tasks from database
app.post('/api/tasks/clear', (req, res) => {
  if (writeTasks([])) {
    res.json({ message: 'Database cleared successfully', tasks: [] });
  } else {
    res.status(500).json({ error: 'Failed to clear database' });
  }
});

// Global error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal Server Error' });
});

// Start the server
app.listen(PORT, () => {
  console.log(`==================================================`);
  console.log(`🚀 TaskFlow backend running at http://localhost:${PORT}`);
  console.log(`📂 Serving static frontend from: ${path.join(__dirname, 'public')}`);
  console.log(`==================================================`);
});

module.exports = app;
