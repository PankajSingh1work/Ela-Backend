# Database Setup

## 🗄️ **Supabase Database Setup**

This folder contains the complete SQL setup for your Ela AI Assistant database.

### **📁 Files**
- **`SUPABASE_SETUP.sql`** - Complete database setup (tables, indexes, RLS, triggers)

### **🚀 Quick Setup**

1. **Go to Supabase Dashboard**
   - Open your Supabase project
   - Navigate to **SQL Editor**

2. **Execute Setup SQL**
   - Copy the entire contents of `SUPABASE_SETUP.sql`
   - Paste into SQL Editor
   - Click **Run**

3. **Verify Setup**
   - Check **Table Editor** to see your tables:
     - `chat_sessions` - Chat conversation metadata
     - `chats` - Individual chat messages

### **📊 Database Structure**

```
chat_sessions
├── id (UUID, Primary Key)
├── user_id (UUID, Foreign Key → auth.users)
├── title (TEXT)
├── created_at (TIMESTAMPTZ)
└── updated_at (TIMESTAMPTZ)

chats
├── id (UUID, Primary Key)
├── user_id (UUID, Foreign Key → auth.users)
├── session_id (UUID, Foreign Key → chat_sessions)
├── role (TEXT: 'user' | 'assistant')
├── content (TEXT)
└── created_at (TIMESTAMPTZ)
```

### **🔒 Security Features**
- ✅ **Row Level Security (RLS)** enabled
- ✅ **User isolation** - users can only access their own data
- ✅ **Automatic timestamps** - sessions update when messages are added
- ✅ **Cascade deletes** - cleanup when users are deleted

### **⚡ Performance Features**
- ✅ **Optimized indexes** for fast queries
- ✅ **Efficient pagination** support
- ✅ **Automatic session updates** via triggers

That's it! Your database is ready for the Ela AI Assistant. 🎉