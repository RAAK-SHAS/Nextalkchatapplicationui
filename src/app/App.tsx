import React, { useState, useEffect } from 'react';
import { Sidebar } from './components/nex-talk/Sidebar';
import { ChatArea } from './components/nex-talk/ChatArea';
import { LoginScreen } from './components/nex-talk/LoginScreen';
import { OnlineSidebar } from './components/nex-talk/OnlineSidebar';
import { SettingsScreen } from './components/nex-talk/SettingsScreen';
import { ProfileModal } from './components/nex-talk/ProfileModal';
import { CallModal } from './components/nex-talk/CallModal';
import { api } from './utils/api';

// Mock initial data
const INITIAL_USER = {
  id: 'me',
  name: '',
  avatar: '',
  status: 'online' as const,
  bio: 'Available'
};

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [currentUser, setCurrentUser] = useState(INITIAL_USER);
  const [activeChatId, setActiveChatId] = useState<string | undefined>();
  const [isOnlineSidebarOpen, setIsOnlineSidebarOpen] = useState(false);
  const [mainView, setMainView] = useState<'chat' | 'settings'>('chat');
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [chats, setChats] = useState<any[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<any[]>([]);
  
  // Call State
  const [isCallModalOpen, setIsCallModalOpen] = useState(false);
  const [isVideoCall, setIsVideoCall] = useState(false);

  useEffect(() => {
    if (isLoggedIn) {
        const fetchData = async () => {
            try {
                const [chatsData, usersData] = await Promise.all([
                  api.getChats(),
                  api.getUsers()
                ]);
                
                if (Array.isArray(chatsData)) {
                    setChats(chatsData);
                }
                
                if (Array.isArray(usersData)) {
                    // Filter out current user from online list
                    setOnlineUsers(usersData.filter((u: any) => u.id !== currentUser.id));
                }
            } catch (e) {
                console.error("Failed to fetch data", e);
            }
        };

        fetchData();
        const interval = setInterval(fetchData, 5000);
        return () => clearInterval(interval);
    }
  }, [isLoggedIn, currentUser.id]);

  const handleCreateChat = async (name: string, isGroup: boolean) => {
    try {
        const newChat = {
            id: crypto.randomUUID(),
            name,
            isGroup,
            avatar: `https://ui-avatars.com/api/?name=${name}&background=random`,
            members: isGroup ? 1 : 2,
            status: 'online',
            lastMessage: 'Chat created',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            unreadCount: 0
        };
        await api.createChat(newChat);
        setChats(prev => [newChat, ...prev]);
        setActiveChatId(newChat.id);
    } catch (e) {
        console.error("Failed to create chat", e);
    }
  };

  const handleJoin = (username: string, avatar: string) => {
    const sessionId = crypto.randomUUID();
    const newUser = { ...currentUser, id: sessionId, name: username, avatar };
    setCurrentUser(newUser);
    setIsLoggedIn(true);
    
    // Create user in backend
    api.updateUser(sessionId, { 
       name: username, 
       avatar, 
       status: 'online',
       role: 'Member' 
    }).catch(console.error);
  };

  const handleSelectChat = (chatId: string) => {
    setActiveChatId(chatId);
    setMainView('chat');
  };

  const handleUpdateProfile = (data: any) => {
    const updatedUser = { ...currentUser, ...data };
    setCurrentUser(updatedUser);
    api.updateUser(currentUser.id, data).catch(console.error);
  };

  const handleStartCall = (video: boolean) => {
    setIsVideoCall(video);
    setIsCallModalOpen(true);
  };

  if (!isLoggedIn) {
    return <LoginScreen onJoin={handleJoin} />;
  }

  const activeChat = chats.find(c => c.id === activeChatId);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#121212] font-sans text-white">
      <Sidebar 
        currentUser={currentUser}
        chats={chats}
        onlineUsers={onlineUsers}
        activeChatId={mainView === 'chat' ? activeChatId : undefined}
        onSelectChat={handleSelectChat}
        onCreateChat={handleCreateChat}
        onToggleOnlineSidebar={() => setIsOnlineSidebarOpen(!isOnlineSidebarOpen)}
        onOpenProfile={() => setIsProfileModalOpen(true)}
        onOpenSettings={() => setMainView('settings')}
      />
      
      {mainView === 'chat' ? (
        <ChatArea 
          activeChat={activeChat} 
          currentUser={currentUser} 
          onStartCall={handleStartCall}
        />
      ) : (
        <SettingsScreen />
      )}

      <OnlineSidebar 
        isOpen={isOnlineSidebarOpen} 
        onClose={() => setIsOnlineSidebarOpen(false)}
        users={onlineUsers}
        onMessageUser={(userId) => {
           console.log("Message user:", userId);
           setIsOnlineSidebarOpen(false);
           // Logic to find or create chat with user would go here
        }}
      />

      <ProfileModal 
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        currentUser={currentUser}
        onSave={handleUpdateProfile}
      />
      
      <CallModal 
        isOpen={isCallModalOpen}
        onClose={() => setIsCallModalOpen(false)}
        activeChat={activeChat}
        isVideo={isVideoCall}
      />
    </div>
  );
}
