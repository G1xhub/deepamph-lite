import React, { useState, useRef, useEffect } from 'react';
import { Player, World } from '../types';
import { askGuide } from '../services/geminiService';
import { MessageSquare, X, Send } from 'lucide-react';

interface GuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  player: Player;
  world: World;
}

interface Message {
  sender: 'user' | 'guide';
  text: string;
}

export const GuideModal: React.FC<GuideModalProps> = ({ isOpen, onClose, player, world }) => {
  const [messages, setMessages] = useState<Message[]>([
    { sender: 'guide', text: "Greetings, traveler! I am the Guide. Ask me anything about this world." }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMsg = input.trim();
    setMessages(prev => [...prev, { sender: 'user', text: userMsg }]);
    setInput('');
    setIsLoading(true);

    const response = await askGuide(userMsg, player, world, world.time);

    setMessages(prev => [...prev, { sender: 'guide', text: response }]);
    setIsLoading(false);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed bottom-20 right-4 w-80 md:w-96 bg-gray-900 border-4 border-gray-600 rounded-lg shadow-2xl flex flex-col font-sans z-50">
      <div className="bg-gray-800 p-3 flex justify-between items-center border-b-2 border-gray-700">
        <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-500 rounded-full border-2 border-white flex items-center justify-center font-bold text-white">G</div>
            <h3 className="text-white font-bold pixel-font text-sm">The Guide</h3>
        </div>
        <button onClick={onClose} className="text-gray-400 hover:text-white">
          <X size={20} />
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 p-4 h-64 overflow-y-auto space-y-3 bg-gray-900/90">
        {messages.map((msg, idx) => (
          <div key={idx} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[80%] p-2 rounded-md text-sm ${
              msg.sender === 'user' 
                ? 'bg-blue-600 text-white rounded-br-none' 
                : 'bg-gray-700 text-gray-100 rounded-bl-none border border-gray-500'
            }`}>
              {msg.text}
            </div>
          </div>
        ))}
        {isLoading && (
           <div className="flex justify-start">
             <div className="bg-gray-700 text-gray-400 p-2 rounded-md text-xs italic animate-pulse">
               Thinking...
             </div>
           </div>
        )}
      </div>

      <div className="p-3 border-t-2 border-gray-700 bg-gray-800 flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          placeholder="Ask for help..."
          className="flex-1 bg-gray-900 border border-gray-600 rounded px-3 py-1 text-white text-sm focus:outline-none focus:border-blue-500"
        />
        <button 
          onClick={handleSend}
          disabled={isLoading}
          className="bg-blue-600 hover:bg-blue-500 text-white p-2 rounded disabled:opacity-50"
        >
          <Send size={16} />
        </button>
      </div>
    </div>
  );
};
