import { supabase, isSupabaseConfigured } from './supabase';
import { parseCSV, parseProjectionCSV, parseBidDataCSV, parseAECSV, cleanId, selectLatestPilotSnapshotRows, excludeRetiredPilotRows } from '../utils/dataProcessor';
import { DEFAULT_SENIORITY_LIST, DEFAULT_PROJECTION_LIST } from '../utils/defaultData';
import { PROJECTION_LIST_CSV } from '../seniority_data/data';
import { adminUpload } from './adminAuth';

const FALLBACK_FILES = {
    pilots: 'seniority_data/February%202026%20Seniority%20List(Seniority).csv',
    bids: 'seniority_data/BidData.csv'
};

class DataService {

    async fetchAllRows(tableName, matchColumn, matchValue, selectColumns = '*') {
        let allRows = [];
        let from = 0;
        const step = 1000;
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

    async fetchPilotSnapshots() {
        const pageSize = 1000;
        const concurrentPages = 8;
        const fetchPage = (from, includeCount = false) => supabase
            .from('pilots')
            .select('*', includeCount ? { count: 'exact' } : undefined)
            .order('snapshot_date', { ascending: false, nullsFirst: false })
            .order('employee_id', { ascending: true })
            .order('id', { ascending: true })
            .range(from, from + pageSize - 1);

        console.log('[DataService] Fetching all rows for pilots...');
        const { data: firstPage, count, error: firstError } = await fetchPage(0, true);
        if (firstError) throw firstError;
        if (count === null) throw new Error('Could not count pilot snapshots.');

        const rows = firstPage || [];
        for (let from = pageSize; from < count; from += pageSize * concurrentPages) {
            const offsets = Array.from(
                { length: Math.min(concurrentPages, Math.ceil((count - from) / pageSize)) },
                (_, index) => from + index * pageSize
            );
            const pages = await Promise.all(offsets.map(offset => fetchPage(offset)));
            for (const page of pages) {
                if (page.error) throw page.error;
                rows.push(...(page.data || []));
            }
        }
        console.log(`[DataService] Completed fetch for pilots. Total rows: ${rows.length}`);
        return rows;
    }

    async fetchLatestPilotRows() {
        const pageSize = 1000;
        const concurrentPages = 4;
        const fetchPage = (from, includeCount = false) => supabase
            .from('v_latest_pilots')
            .select('*', includeCount ? { count: 'exact' } : undefined)
            .order('id', { ascending: true })
            .range(from, from + pageSize - 1);

        const started = performance.now();
        const { data: firstPage, count, error: firstError } = await fetchPage(0, true);
        if (firstError) throw firstError;
        if (count === null) throw new Error('Could not count latest pilots.');

        const rows = firstPage || [];
        for (let from = pageSize; from < count; from += pageSize * concurrentPages) {
            const offsets = Array.from(
                { length: Math.min(concurrentPages, Math.ceil((count - from) / pageSize)) },
                (_, index) => from + index * pageSize
            );
            const pages = await Promise.all(offsets.map(offset => fetchPage(offset)));
            for (const page of pages) {
                if (page.error) throw page.error;
                rows.push(...(page.data || []));
            }
        }
        console.log(`[DataService] Loaded ${rows.length} latest pilots in ${Math.round(performance.now() - started)}ms.`);
        return rows;
    }

    async fetchLatestPilots() {
        if (this.pendingPilotLoad) return this.pendingPilotLoad;
        const load = this.loadLatestPilots();
        this.pendingPilotLoad = load;
        try {
            return await load;
        } finally {
            if (this.pendingPilotLoad === load) this.pendingPilotLoad = null;
        }
    }

    async loadLatestPilots() {
        if (isSupabaseConfigured()) {
            try {
                let rows;
                try {
                    rows = await this.fetchLatestPilotRows();
                } catch (error) {
                    // Older installations may not have applied the view yet.
                    if (error.code !== 'PGRST205' && error.code !== '42P01') throw error;
                    console.warn('[DataService] Latest-pilots view missing; using historical snapshot pagination.');
                    rows = excludeRetiredPilotRows(selectLatestPilotSnapshotRows(await this.fetchPilotSnapshots()));
                }
                if (rows.length > 0) {
                    return rows.map(this.mapDbPilotToAppPilot);
                }
            } catch (err) {
                console.warn("Database fetch failed, falling back to local.", err);
            }
        }
        return this.fetchLocalPilots();
    }

    async uploadPilots(csvText) {
        const result = await adminUpload('/api/admin/upload/pilots', csvText);
        this.pendingPilotLoad = null;
        console.log(`[Admin] Pilots upload complete: ${result.count} records written.`);
    }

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
                    const data = await this.fetchAllRows('projections', 'snapshot_date', latest.snapshot_date);
                    if (data) {
                        return data.map(this.mapDbProjectionToAppProjection);
                    }
                }
            } catch (err) { console.warn(err); }
        }
        return this.fetchLocalProjections();
    }

    async uploadProjections(csvText) {
        const result = await adminUpload('/api/admin/upload/projections', csvText);
        console.log(`[Admin] Projections upload complete: ${result.count} records written.`);
    }

    async fetchLatestBidData() {
        if (isSupabaseConfigured()) {
            try {
                const data = await this.fetchAllRows('bid_data');
                if (data) {
                    return data.map(this.mapDbBidToAppBid);
                }
            } catch (err) { console.warn(err); }
        }
        return this.fetchLocalBidData();
    }

    async uploadBidData(csvText) {
        const result = await adminUpload('/api/admin/upload/bid-data', csvText);
        console.log(`[Admin] Bid data upload complete: ${result.count} records written.`);
    }

    async fetchProjectedAssignments() {
        if (!isSupabaseConfigured()) return [];
        try {
            const data = await this.fetchAllRows('v_projected_pilot_assignments');
            return (data || []).map(d => ({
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
            const data = await this.fetchAllRows('ae_awards', undefined, undefined, 'award_date');
            if (data) {
                const dates = Array.from(new Set(data.map(d => d.award_date)));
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
                const { data: latest } = await supabase
                    .from('ae_awards')
                    .select('award_date')
                    .order('award_date', { ascending: false })
                    .limit(1)
                    .single();

                if (latest) {
                    const data = await this.fetchAllRows('ae_awards', 'award_date', latest.award_date);
                    if (data) {
                        return data.map(this.mapDbAEToAppAE);
                    }
                }
            } catch (err) { console.warn(err); }
        }
        return [];
    }

    async uploadAEData(csvText) {
        const result = await adminUpload('/api/admin/upload/ae-awards', csvText);
        console.log(`[Admin] AE upload complete: ${result.count} records written.`);
        return result.count;
    }

    parseAwardDate(dateStr) {
        if (!dateStr) return null;
        const str = String(dateStr).trim();

        // Format: DDMMMYY or DDMMMYYYY  (e.g. 16JUL26 or 16JUL2026)
        const dmy = str.match(/^(\d{1,2})([A-Za-z]{3})(\d{2,4})$/);
        if (dmy) {
            const day = parseInt(dmy[1], 10);
            const monthStr = dmy[2].toUpperCase();
            let year = parseInt(dmy[3], 10);
            if (year < 100) year += 2000;
            const months = {
                JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5,
                JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11
            };
            if (months[monthStr] === undefined) return null;
            return new Date(Date.UTC(year, months[monthStr], day));
        }

        // Format: M/D/YYYY or MM/DD/YYYY  (e.g. 7/15/2026)
        const mdy = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (mdy) {
            const month = parseInt(mdy[1], 10) - 1;
            const day = parseInt(mdy[2], 10);
            const year = parseInt(mdy[3], 10);
            return new Date(Date.UTC(year, month, day));
        }

        // Format: YYYY-MM-DD  (ISO)
        const iso = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (iso) {
            return new Date(str);
        }

        return null;
    }

    async fetchLocalPilots() {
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

    async fetchLocalProjections() {
        return parseProjectionCSV(PROJECTION_LIST_CSV || DEFAULT_PROJECTION_LIST);
    }

    async fetchLocalBidData() {
        try {
            const response = await fetch(FALLBACK_FILES.bids);
            if (!response.ok) return [];
            const text = await response.text();
            return parseBidDataCSV(text);
        } catch (e) {
            return [];
        }
    }

    mapDbPilotToAppPilot(dbRecord) {
        return {
            seniorityNumber: dbRecord.seniority_number,
            employeeId: cleanId(dbRecord.employee_id),
            name: dbRecord.name,
            base: dbRecord.base,
            fleet: dbRecord.fleet,
            seat: dbRecord.seat || 'B',
            category: `${dbRecord.base}${dbRecord.fleet}${dbRecord.seat}`,
            hireDate: dbRecord.hire_date ? new Date(dbRecord.hire_date) : null,
            retireDate: dbRecord.retire_date ? new Date(dbRecord.retire_date) : null
        };
    }

    mapDbProjectionToAppProjection(dbRecord) {
        return {
            rank: dbRecord.rank,
            seniorityNumber: dbRecord.seniority_number,
            employeeId: cleanId(dbRecord.employee_id),
            base: dbRecord.base,
            fleet: dbRecord.fleet,
            seat: dbRecord.seat || 'B'
        };
    }

    mapDbBidToAppBid(dbRecord) {
        return {
            period: dbRecord.period,
            base: dbRecord.base,
            fleet: dbRecord.fleet,
            seat: dbRecord.seat || 'B',
            seniorityNumber: dbRecord.seniority_number,
            employeeId: cleanId(dbRecord.employee_id),
            isLineHolder: dbRecord.is_line_holder,
            hasVacation: dbRecord.has_vacation
        };
    }

    mapDbAEToAppAE(dbRecord) {
        return {
            awardDate: dbRecord.award_date,
            awardType: dbRecord.award_type,
            category: dbRecord.category || dbRecord.new_category,
            base: dbRecord.base,
            fleet: dbRecord.fleet,
            seat: dbRecord.seat,
            employeeId: cleanId(dbRecord.employee_id),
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
