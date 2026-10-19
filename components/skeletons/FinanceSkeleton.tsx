'use client';

import React from 'react';
import { Skeleton } from '@/components/ui/Skeleton';
import '../../app/finance.css';

export function FinanceSkeleton() {
  return (
    <div className="fin-container" role="status" aria-busy="true" aria-label="Loading financial data...">
      {/* 1. HEADER */}
      <div className="fin-header">
        <div className="fin-header-left">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <Skeleton variant="circle" width={24} height={24} />
            <Skeleton variant="text" width={140} height={28} />
          </div>
          <Skeleton variant="text" width={360} height={14} style={{ marginTop: '6px' }} />
        </div>

        <div className="fin-header-actions">
          <Skeleton variant="rect" width={90} height={32} style={{ borderRadius: '5px' }} />
          <Skeleton variant="rect" width={115} height={32} style={{ borderRadius: '5px' }} />
          <Skeleton variant="rect" width={135} height={32} style={{ borderRadius: '5px' }} />
        </div>
      </div>

      {/* 2. TOP 4 SUMMARY METRIC CARDS */}
      <div className="fin-summary-grid">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="fin-metric-card">
            <div className="fin-metric-top">
              <Skeleton variant="text" width="60%" height={12} />
              <Skeleton variant="rect" width={32} height={32} style={{ borderRadius: '6px' }} />
            </div>
            <Skeleton variant="text" width="55%" height={30} style={{ margin: '10px 0 6px' }} />
            <Skeleton variant="text" width="85%" height={11} />
          </div>
        ))}
      </div>

      {/* 3. REVENUE OVERVIEW CHART CARD */}
      <section className="fin-section-card" style={{ marginBottom: '2rem' }}>
        <div className="fin-section-header">
          <div className="fin-section-title-wrap">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '6px' }}>
              <Skeleton variant="circle" width={18} height={18} />
              <Skeleton variant="text" width={160} height={18} />
            </div>
            <Skeleton variant="text" width={280} height={13} />
          </div>

          <div className="fin-filter-tabs">
            <Skeleton variant="rect" width={65} height={26} style={{ borderRadius: '4px' }} />
            <Skeleton variant="rect" width={60} height={26} style={{ borderRadius: '4px' }} />
            <Skeleton variant="rect" width={55} height={26} style={{ borderRadius: '4px' }} />
          </div>
        </div>

        {/* Chart Bars Placeholder */}
        <div style={{ height: '180px', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '1rem', padding: '1rem 1.5rem 0' }}>
          {[45, 65, 30, 80, 50, 70, 95, 60].map((h, idx) => (
            <div key={idx} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', height: '100%', justifyContent: 'flex-end' }}>
              <Skeleton variant="text" width="70%" height={10} />
              <Skeleton variant="rect" width="60%" height={`${h}%`} style={{ borderRadius: '4px 4px 0 0' }} />
              <Skeleton variant="text" width="80%" height={10} />
            </div>
          ))}
        </div>
      </section>

      {/* 4. FILTER & SEARCH BAR */}
      <div className="fin-filter-bar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: '1 1 auto', flexWrap: 'wrap' }}>
          <Skeleton variant="rect" width={240} height={32} style={{ borderRadius: '5px' }} />
          <Skeleton variant="rect" width={180} height={32} style={{ borderRadius: '5px' }} />
        </div>
        <Skeleton variant="text" width={140} height={14} />
      </div>

      {/* 5. NAVIGATION TABS */}
      <div className="fin-nav-tabs" style={{ marginBottom: '1.5rem' }}>
        <div className="fin-nav-tab active" style={{ pointerEvents: 'none' }}>
          <Skeleton variant="text" width={150} height={16} />
        </div>
        <div className="fin-nav-tab" style={{ pointerEvents: 'none' }}>
          <Skeleton variant="text" width={140} height={16} />
        </div>
        <div className="fin-nav-tab" style={{ pointerEvents: 'none' }}>
          <Skeleton variant="text" width={110} height={16} />
        </div>
        <div className="fin-nav-tab" style={{ pointerEvents: 'none' }}>
          <Skeleton variant="text" width={130} height={16} />
        </div>
      </div>

      {/* 6. TABLE CARD */}
      <div className="fin-section-card">
        <div className="fin-section-header" style={{ marginBottom: '1rem' }}>
          <div>
            <Skeleton variant="text" width={200} height={18} style={{ marginBottom: '6px' }} />
            <Skeleton variant="text" width={280} height={12} />
          </div>
        </div>

        <div className="fin-table-wrapper">
          <table className="fin-table">
            <thead>
              <tr>
                <th style={{ width: '26%' }}><Skeleton variant="text" width={90} height={12} /></th>
                <th style={{ width: '13%' }}><Skeleton variant="text" width={70} height={12} /></th>
                <th style={{ width: '13%' }}><Skeleton variant="text" width={70} height={12} /></th>
                <th style={{ width: '13%' }}><Skeleton variant="text" width={70} height={12} /></th>
                <th style={{ width: '11%' }}><Skeleton variant="text" width={60} height={12} /></th>
                <th style={{ width: '12%' }}><Skeleton variant="text" width={70} height={12} /></th>
                <th style={{ width: '12%' }}><Skeleton variant="text" width={50} height={12} /></th>
              </tr>
            </thead>
            <tbody>
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <tr key={i}>
                  <td>
                    <Skeleton variant="text" width="75%" height={14} style={{ marginBottom: '4px' }} />
                    <Skeleton variant="text" width="45%" height={11} />
                  </td>
                  <td><Skeleton variant="pill" width={70} height={20} /></td>
                  <td><Skeleton variant="pill" width={70} height={20} /></td>
                  <td><Skeleton variant="pill" width={70} height={20} /></td>
                  <td><Skeleton variant="pill" width={60} height={20} /></td>
                  <td><Skeleton variant="pill" width={70} height={20} /></td>
                  <td><Skeleton variant="pill" width={65} height={20} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default FinanceSkeleton;
