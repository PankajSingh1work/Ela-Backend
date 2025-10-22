-- =====================================================
-- ELA AI ASSISTANT - COMPLETE SUPABASE DATABASE SETUP
-- =====================================================
-- 
-- This file contains all SQL commands needed to set up your Supabase database
-- for the Ela AI Assistant application.
--
-- INSTRUCTIONS:
-- 1. Go to your Supabase project dashboard
-- 2. Navigate to SQL Editor
-- 3. Copy and paste this entire file
-- 4. Execute the SQL commands
-- 5. Verify tables are created successfully
--
-- =====================================================

-- =====================================================
-- 1. CREATE TABLES
-- =====================================================

-- Create chat_sessions table for organizing conversations
CREATE TABLE IF NOT EXISTS chat_sessions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL DEFAULT 'New Chat',
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Create chats table for individual messages
CREATE TABLE IF NOT EXISTS chats (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  session_id UUID REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- 2. CREATE INDEXES FOR PERFORMANCE
-- =====================================================

-- Indexes for chat_sessions table
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_id_updated_at 
ON chat_sessions(user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_id 
ON chat_sessions(user_id);

-- Indexes for chats table
CREATE INDEX IF NOT EXISTS idx_chats_session_id_created_at 
ON chats(session_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_chats_user_id_created_at 
ON chats(user_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_chats_user_id 
ON chats(user_id);

-- =====================================================
-- 3. ENABLE ROW LEVEL SECURITY (RLS)
-- =====================================================

-- Enable RLS on both tables
ALTER TABLE chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE chats ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- 4. CREATE RLS POLICIES
-- =====================================================

-- Drop existing policies if they exist (for clean setup)
DROP POLICY IF EXISTS "Users can manage their own chat sessions" ON chat_sessions;
DROP POLICY IF EXISTS "Users can manage their own chats" ON chats;

-- Chat Sessions Policies
CREATE POLICY "Users can manage their own chat sessions" ON chat_sessions
  FOR ALL 
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Chats Policies  
CREATE POLICY "Users can manage their own chats" ON chats
  FOR ALL 
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- =====================================================
-- 5. CREATE FUNCTIONS AND TRIGGERS
-- =====================================================

-- Function to update chat_sessions.updated_at when chats are added
CREATE OR REPLACE FUNCTION update_chat_session_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE chat_sessions 
  SET updated_at = NOW() 
  WHERE id = NEW.session_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to automatically update session timestamp
DROP TRIGGER IF EXISTS trigger_update_chat_session_timestamp ON chats;
CREATE TRIGGER trigger_update_chat_session_timestamp
  AFTER INSERT ON chats
  FOR EACH ROW
  EXECUTE FUNCTION update_chat_session_timestamp();

-- =====================================================
-- 6. ADD HELPFUL COMMENTS
-- =====================================================

-- Table comments
COMMENT ON TABLE chat_sessions IS 'Stores chat session metadata for organizing conversations';
COMMENT ON TABLE chats IS 'Stores individual chat messages within sessions';

-- Column comments for chat_sessions
COMMENT ON COLUMN chat_sessions.id IS 'Unique identifier for each chat session';
COMMENT ON COLUMN chat_sessions.user_id IS 'Reference to the user who owns this chat session';
COMMENT ON COLUMN chat_sessions.title IS 'Display title for the chat session (auto-generated from first message)';
COMMENT ON COLUMN chat_sessions.created_at IS 'Timestamp when the session was created';
COMMENT ON COLUMN chat_sessions.updated_at IS 'Timestamp when the session was last updated (auto-updated on new messages)';

-- Column comments for chats
COMMENT ON COLUMN chats.id IS 'Unique identifier for each chat message';
COMMENT ON COLUMN chats.user_id IS 'Reference to the user who owns this message';
COMMENT ON COLUMN chats.session_id IS 'Reference to the chat session this message belongs to';
COMMENT ON COLUMN chats.role IS 'Message role: either "user" or "assistant"';
COMMENT ON COLUMN chats.content IS 'The actual message content/text';
COMMENT ON COLUMN chats.created_at IS 'Timestamp when the message was created';

-- =====================================================
-- 7. VERIFY SETUP (OPTIONAL TEST QUERIES)
-- =====================================================

-- Check if tables were created successfully
SELECT 
  schemaname,
  tablename,
  tableowner
FROM pg_tables 
WHERE tablename IN ('chat_sessions', 'chats')
ORDER BY tablename;

-- Check if indexes were created
SELECT 
  indexname,
  tablename,
  indexdef
FROM pg_indexes 
WHERE tablename IN ('chat_sessions', 'chats')
ORDER BY tablename, indexname;

-- Check if RLS policies are active
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies 
WHERE tablename IN ('chat_sessions', 'chats')
ORDER BY tablename, policyname;

-- =====================================================
-- 8. SAMPLE DATA (OPTIONAL - FOR TESTING)
-- =====================================================

-- Uncomment the following lines to insert sample data for testing
-- Replace 'your-user-id-here' with an actual user ID from auth.users

/*
-- Insert a sample chat session
INSERT INTO chat_sessions (user_id, title) 
VALUES ('your-user-id-here', 'Welcome Chat');

-- Get the session ID (you'll need this for the next insert)
-- SELECT id FROM chat_sessions WHERE user_id = 'your-user-id-here' LIMIT 1;

-- Insert sample messages (replace session-id-here with actual session ID)
INSERT INTO chats (user_id, session_id, role, content) VALUES
('your-user-id-here', 'session-id-here', 'user', 'Hello! This is a test message.'),
('your-user-id-here', 'session-id-here', 'assistant', 'Hello! I''m Ela, your AI assistant. How can I help you today?');
*/

-- =====================================================
-- SETUP COMPLETE!
-- =====================================================

-- Your Supabase database is now ready for the Ela AI Assistant!
-- 
-- What was created:
-- ✅ chat_sessions table - for organizing conversations
-- ✅ chats table - for individual messages
-- ✅ Indexes - for optimal query performance
-- ✅ RLS policies - for data security
-- ✅ Triggers - for automatic timestamp updates
-- ✅ Comments - for documentation
--
-- Next steps:
-- 1. Verify tables appear in your Supabase dashboard
-- 2. Test your backend API endpoints
-- 3. Deploy your application
--
-- Need help? Check the backend/DEPLOYMENT_CHECKLIST.md file!