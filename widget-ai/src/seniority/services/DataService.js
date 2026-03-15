
import { supabase, isSupabaseConfigured } from './supabase';
import { Pilot, ProjectedPilot, BidData, AEData, ProjectedAssignment } from '../types';
import { parseCSV, parseProjectionCSV, parseBidDataCSV, parseAECSV, cleanId } from '../utils/dataProcessor';
import { DEFAULT_SENIORITY_LIST, DEFAULT_PROJECTION_LIST } from '../utils/defaultData';
import { PROJECTION_LIST_CSV } from '../seniority_data/data';

// Fallback to local files if DB is not connected
const FALLBACK_FILES = {
    pilots: 'seniority_data/February%202026%20Seniority%20List(Seniority).csv',
    bids: 'seniority_data/BidData.csv'
};

class DataService {
    
    //Helper to fetch all rows via pagination to bypass API limits
    private async fetchAllRows(tableName, matchColumn, matchValue, selectColumns= '*') {
        let allRows= [];
        let from = 0;
        const step = 1000; // IMPORTANT: Must match Supabase API max row limit (1000)
        let keepFetching = true;

        console.log(`[DataService] Fetching all rows for ${tableName}...`);

        while (keepFetching) {
            let query = supabase
                .from(tableName)
                .select(selectColumns)
                .range(from, from + step - 1);

            if (matchColumn && matchValue) {
                query = query.eq(matchColumn, matchValue);
            }

            const { data, error } = await query;

            if (error) {
                console.error(`Error fetching ${tableName} range ${from}-${from + step}:`, error);
                throw error;
            }

            if (data && data.length > 0) {
                allRows = allRows.concat(data);
                // If we received fewer rows than the step size, we've reached the end
                if (data.length < step) {
                    keepFetching = false;
                } else {
                    from += step;
                }
            } else {
                keepFetching = false;
            }
        }
        
        console.log(`[DataService] Completed fetch for ${tableName}. Total rows: ${allRows.length}`);
        return allRows;
    }

    // --- PILOTS (SENIORITY LIST) ---
    
    async fetchLatestPilots() {
        if (isSupabaseConfigured()) {
            try {
                // Get the most recent snapshot date
                const { data: latest } = await supabase
                    .from('pilots')
                    .select('snapshot_date')
                    .order('snapshot_date', { ascending: false })
                    .limit(1)
                    .single();

                if (latest) {
                    // Use pagination helper
                    const data = await this.fetchAllRows('pilots', 'snapshot_date', latest.snapshot_date);
                    if (data) {
                        return data.map(this.mapDbPilotToAppPilot);
                    }
                }
            } catch (err) {
                console.warn("Database fetch failed, falling back to local.", err);
            }
        }
        
        // Fallback: Fetch local CSV
        return this.fetchLocalPilots();
    }

    async uploadPilots(csvText) {
        const pilots = parseCSV(csvText);
        
        if (isSupabaseConfigured()) {
            const snapshotDate = new Date().toISOString();
            const dbPayload = pilots.map(p => ({
                employee_id: p.employeeId,
                seniority_number: p.seniorityNumber,
                name: p.name,
                base: p.base,
                fleet: p.fleet,
                seat: p.seat,
                hire_date: p.hireDate,
                retire_date: p.retireDate,
                snapshot_date: snapshotDate
            }));

            // Insert in batches of 1000 to avoid payload limits
            const BATCH_SIZE = 1000;
            for (let i = 0; i < dbPayload.length; i += BATCH_SIZE) {
                const batch = dbPayload.slice(i, i + BATCH_SIZE);
                const { error } = await supabase.from('pilots').insert(batch);
                if (error) console.error("Error inserting pilots batch:", error);
            }
        } else {
            console.log("Supabase not configured. Data parsed locally but not persisted.");
        }
    }

    // --- PROJECTIONS ---

    async fetchLatestProjections() {
        if (isSupabaseConfigured()) {
             try {
                const { data: latest } = await supabase
                    .from('projections')
                    .select('snapshot_date')
                    .order('snapshot_date', { ascending: false })
                    .limit(1)
                    .single();

                if (latest) {
                    // Use pagination helper
                    const data = await this.fetchAllRows('projections', 'snapshot_date', latest.snapshot_date);
                    if (data) {
                        return data.map(this.mapDbProjectionToAppProjection);
                    }
                }
            } catch (err) { console.warn(err); }
        }

        // Fallback
        return this.fetchLocalProjections();
    }

    async uploadProjections(csvText) {
        const projections = parseProjectionCSV(csvText);
         if (isSupabaseConfigured()) {
            const snapshotDate = new Date().toISOString();
            const dbPayload = projections.map(p => ({
                employee_id: p.employeeId,
                seniority_number: p.seniorityNumber,
                rank: p.rank,
                base: p.base,
                fleet: p.fleet,
                seat: p.seat,
                snapshot_date: snapshotDate
            }));
             const BATCH_SIZE = 1000;
             for (let i = 0; i < dbPayload.length; i += BATCH_SIZE) {
                 await supabase.from('projections').insert(dbPayload.slice(i, i + BATCH_SIZE));
             }
        }
    }

    // --- BID DATA ---

    async fetchLatestBidData() {
        if (isSupabaseConfigured()) {
            try {
                // Fetch all bid data (pagination required as this table grows large)
                // Note: We are fetching ALL bid history here for the charts
                const data = await this.fetchAllRows('bid_data');
                if (data) {
                    return data.map(this.mapDbBidToAppBid);
                }
            } catch (err) { console.warn(err); }
        }
        return this.fetchLocalBidData();
    }

    async uploadBidData(csvText) {
        const bids = parseBidDataCSV(csvText);
        if (bids.length === 0) return;

        if (isSupabaseConfigured()) {
            const snapshotDate = new Date().toISOString();
            
            // Find all unique periods in the uploaded file
            const periods = Array.from(new Set(bids.map(b => b.period)));
            
            // Delete existing records for these periods to overwrite them
            for (const period of periods) {
                const { error } = await supabase
                    .from('bid_data')
                    .delete()
                    .eq('period', period);
                    
                if (error) {
                    console.error(`Error deleting existing bid data for period ${period}:`, error);
                }
            }

            const dbPayload = bids.map(b => ({
                employee_id: b.employeeId,
                seniority_number: b.seniorityNumber,
                period: b.period,
                base: b.base,
                fleet: b.fleet,
                seat: b.seat,
                is_line_holder: b.isLineHolder,
                has_vacation: b.hasVacation,
                snapshot_date: snapshotDate
            }));
            
            const BATCH_SIZE = 1000;
            for (let i = 0; i < dbPayload.length; i += BATCH_SIZE) {
                await supabase.from('bid_data').insert(dbPayload.slice(i, i + BATCH_SIZE));
            }
        }
    }

    // --- AE DATA ---

    async fetchProjectedAssignments() {
    if (!isSupabaseConfigured()) return [];
    
    try {
        const data = await this.fetchAllRows('v_projected_pilot_assignments');
        
        return (data || []).map((d) => ({
          employeeId: cleanId(d.employee_id),
          base: d.new_base || d.current_base,
          fleet: d.new_fleet || d.current_fleet,
          seat: d.new_seat || d.current_seat,
          awardDate: d.last_award_date,
          currentCategory: `${d.current_base || ''}${d.current_fleet || ''}${d.current_seat || ''}`,
          newCategory: `${d.new_base || ''}${d.new_fleet || ''}${d.new_seat || ''}`,
          assignmentChanged: d.assignment_changed,
          conversionDate: d.project_conversion,
          trainingMonth: d.projected_training_month,
          bypassAward: d.bypass,
          retirementDate: d.retirement_date
        }));
    } catch (error) {
        console.error('Error fetching projected assignments:', error);
        return [];
    }
  }

  async fetchAEAwardDates() {
      if (!isSupabaseConfigured()) return [];
      try {
          // Since Supabase JS doesn't have a distinct method, we can fetch all dates and deduplicate.
          // To avoid fetching too much data, we just select the award_date column.
          const data = await this.fetchAllRows('ae_awards', undefined, undefined, 'award_date');
          if (data) {
              const dates = Array.from(new Set(data.map(d => d.award_date )));
              // Sort descending
              return dates.sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
          }
      } catch (err) { console.warn(err); }
      return [];
  }

  async fetchAEDataByDate(date) {
      if (!isSupabaseConfigured()) return [];
      try {
          const data = await this.fetchAllRows('ae_awards', 'award_date', date);
          if (data) {
              return data.map(this.mapDbAEToAppAE);
          }
      } catch (err) { console.warn(err); }
      return [];
  }

  async fetchLatestAEData() {
        if (isSupabaseConfigured()) {
            try {
                // Get the most recent award date
                const { data: latest } = await supabase
                    .from('ae_awards')
                    .select('award_date')
                    .order('award_date', { ascending: false })
                    .limit(1)
                    .single();

                if (latest) {
                    // Use pagination helper
                    const data = await this.fetchAllRows('ae_awards', 'award_date', latest.award_date);
                    if (data) {
                        return data.map(this.mapDbAEToAppAE);
                    }
                }
            } catch (err) { console.warn(err); }
        }
        // No local fallback for AE data yet
        return [];
    }

    async uploadAEData(csvText) {
        const aeData = parseAECSV(csvText);
        if (aeData.length === 0) return;

        if (isSupabaseConfigured()) {
            // Group by Award Date to handle potential multiple award dates in one file (unlikely but safe)
            // Or just take the first one since they should be consistent.
            // The requirement is: "check if we already have data for the Award date, if so, we should overwrite"
            
            const awardDates = Array.from(new Set(aeData.map(d => d.awardDate)));
            
            for (const date of awardDates) {
                // Delete existing
                // Note: awardDate in DB is 'date' type, in CSV it is string '13FEB26'.
                // We need to convert string date to YYYY-MM-DD for DB query if we stored it as date.
                // However, the parser returns 'awardDate' '13FEB26' in AEData interface.
                // Let's parse it to a proper date object to store in DB 'award_date' column.
                // Wait, the parser logic for 'awardDate' just took cols[0]. 
                // We should probably normalize it.
                // Let's assume we pass the string to DB and let Postgres handle it or parse it here.
                // '13FEB26' is not standard ISO.
                
                // Let's fix the parser to return a Date object or ISO string for awardDate if possible, 
                // OR handle it here.
                // The DB schema I proposed has `award_date date`.
                // So we need to convert '13FEB26' to '2026-02-13'.
                
                const parsedDate = this.parseAwardDate(date);
                if (!parsedDate) {
                    console.error(`Could not parse award date: ${date}`);
                    continue;
                }
                
                const isoDate = parsedDate.toISOString().split('T')[0];

                console.log(`Deleting existing AE data for ${isoDate}...`);
                const { error: deleteError } = await supabase
                    .from('ae_awards')
                    .delete()
                    .eq('award_date', isoDate);
                
                if (deleteError) {
                    console.error("Error deleting existing AE data:", deleteError);
                    throw deleteError;
                }
            }

            const dbPayload = aeData.map(d => {
                const pDate = this.parseAwardDate(d.awardDate);
                return {
                    award_date: pDate ? pDate.toISOString().split('T')[0] : null,
                    award_type: d.awardType,
                    category: d.category,
                    base: d.base,
                    fleet: d.fleet,
                    seat: d.seat,
                    employee_id: d.employeeId,
                    name: d.name,
                    seniority_number: d.seniorityNumber,
                    conv_out_of_seq: d.convOutOfSeq,
                    previous_category: d.previousCategory,
                    bypass_award: d.bypassAward,
                    training_month: d.trainingMonth,
                    conversion_date: d.conversionDate ? d.conversionDate.toISOString().split('T')[0] : null,
                    outside_flying_hours: d.outsideFlyingHours
                };
            }).filter(d => d.award_date !== null); // Filter out invalid dates

            const BATCH_SIZE = 1000;
            for (let i = 0; i < dbPayload.length; i += BATCH_SIZE) {
                const batch = dbPayload.slice(i, i + BATCH_SIZE);
                const { error } = await supabase.from('ae_awards').insert(batch);
                if (error) console.error("Error inserting AE batch:", error);
            }
        }
    }

    private parseAwardDate(dateStr): Date | null {
        // 13FEB26
        const match = dateStr.match(/^(\d{1,2})([A-Za-z]{3})(\d{2})$/);
        if (!match) return null;
        
        const day = parseInt(match[1], 10);
        const monthStr = match[2].toUpperCase();
        let year = parseInt(match[3], 10) + 2000; // Assume 20xx
        
        const months = {
            JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5,
            JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11
        };
        
        return new Date(year, months[monthStr], day);
    }

    // --- PRIVATE HELPERS ---

    private async fetchLocalPilots() {
        try {
            const response = await fetch(FALLBACK_FILES.pilots);
            if (!response.ok) throw new Error("Local file not found");
            const text = await response.text();
            return parseCSV(text);
        } catch (e) {
            console.warn("Using built-in default data string as fallback.");
            return parseCSV(DEFAULT_SENIORITY_LIST);
        }
    }

    private async fetchLocalProjections() {
         // Return Typescript constant if file fetch isn't implemented for projections yet
         return parseProjectionCSV(PROJECTION_LIST_CSV || DEFAULT_PROJECTION_LIST);
    }

    private async fetchLocalBidData() {
        try {
            const response = await fetch(FALLBACK_FILES.bids);
            if (!response.ok) return [];
            const text = await response.text();
            return parseBidDataCSV(text);
        } catch (e) {
            return [];
        }
    }

    // Mappers to convert DB snake_case to App camelCase
    private mapDbPilotToAppPilot(dbRecord): Pilot {
        return {
            seniorityNumber: dbRecord.seniority_number,
            employeeId: dbRecord.employee_id,
            name: dbRecord.name,
            base: dbRecord.base,
            fleet: dbRecord.fleet,
            seat: dbRecord.seat | 'B',
            category: `${dbRecord.base}${dbRecord.fleet}${dbRecord.seat}`,
            hireDate: dbRecord.hire_date ? new Date(dbRecord.hire_date) : null,
            retireDate: dbRecord.retire_date ? new Date(dbRecord.retire_date) : null
        };
    }

    private mapDbProjectionToAppProjection(dbRecord): ProjectedPilot {
        return {
             rank: dbRecord.rank,
             seniorityNumber: dbRecord.seniority_number,
             employeeId: dbRecord.employee_id,
             base: dbRecord.base,
             fleet: dbRecord.fleet,
             seat: dbRecord.seat | 'B'
        };
    }

    private mapDbBidToAppBid(dbRecord): BidData {
        return {
            period: dbRecord.period,
            base: dbRecord.base,
            fleet: dbRecord.fleet,
            seat: dbRecord.seat | 'B',
            seniorityNumber: dbRecord.seniority_number,
            employeeId: dbRecord.employee_id,
            isLineHolder: dbRecord.is_line_holder,
            hasVacation: dbRecord.has_vacation
        };
    }

    private mapDbAEToAppAE(dbRecord): AEData {
        return {
            awardDate: dbRecord.award_date, // Keep YYYY-MM-DD or whatever DB returns
            awardType: dbRecord.award_type,
            category: dbRecord.category || dbRecord.new_category,
            base: dbRecord.base,
            fleet: dbRecord.fleet,
            seat: dbRecord.seat,
            employeeId: dbRecord.employee_id,
            name: dbRecord.name,
            seniorityNumber: dbRecord.seniority_number,
            convOutOfSeq: dbRecord.conv_out_of_seq,
            previousCategory: dbRecord.previous_category || dbRecord.current_category,
            bypassAward: dbRecord.bypass_award,
            trainingMonth: dbRecord.training_month,
            conversionDate: dbRecord.conversion_date ? new Date(dbRecord.conversion_date) : null,
            outsideFlyingHours: dbRecord.outside_flying_hours,
            assignmentChanged: dbRecord.assignment_changed
        };
    }
}

export const dataService = new DataService();
