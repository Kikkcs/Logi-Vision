import React from 'react';
import { NavLink } from 'react-router-dom';

const MobileBottomTabs = ({ tabs }) => {
  return (
    <div className="fixed bottom-0 left-0 w-full h-[80px] bg-[#0D1421] border-t border-[#1E2D45] flex items-center justify-around z-50 pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.5)]">
      {tabs.map((tab) => {
        return (
          <NavLink
            key={tab.id}
            to={tab.path}
            end={tab.exact}
            className={({ isActive }) => `
              flex flex-col items-center justify-center gap-1 w-full h-full pt-2
              ${isActive ? 'text-[#F59E0B]' : 'text-[#6B7FA8] hover:text-[#E8F0FE]'}
              relative
            `}
          >
            {({ isActive }) => {
              const Icon = tab.icon;
              return (
                <>
                  {/* Active Indicator Top Bar */}
                  {isActive && (
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-1 bg-[#F59E0B] rounded-b-md shadow-[0_2px_8px_rgba(245,158,11,0.5)]"></div>
                  )}

                  {tab.badge && (
                    <span className="absolute top-1 right-[calc(50%-18px)] w-4 h-4 bg-[#F43F5E] text-white text-[9px] rounded-full flex justify-center items-center font-bold">
                      {tab.badge}
                    </span>
                  )}

                  <Icon size={24} className={isActive ? 'animate-bounce-short' : ''} />
                  <span className="text-[10px] font-medium tracking-wide">{tab.label}</span>
                </>
              );
            }}
          </NavLink>
        );
      })}
    </div>
  );
};

export default MobileBottomTabs;
