import { supabase, isSupabaseConfigured } from './supabase';
import { parseCSV, parseProjectionCSV, parseBidDataCSV, parseAECSV, cleanId } from '../utils/dataProcessor';
import { DEFAULT_SENIORITY_LIST, DEFAULT_PROJECTION_LIST } from '../utils/defaultData';
import { PROJECTION_LIST_CSV } from '../seniority_data/data';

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

    async fetchLatestPilots() {
        if (isSupabaseConfigured()) {
            try {
                const { data: latest } = await supabase
                    .from('pilots')
                    .select('snapshot_date')
                    .order('snapshot_date', { ascending: false })
                    .limit(1)
                    .single();

                if (latest) {
                    const data = await this.fetchAllRows('pilots', 'snapshot_date', latest.snapshot_date);
                    if (data) {
                        return data.map(this.mapDbPilotToAppPilot);
                    }
                }
            } catch (err) {
                console.warn("Database fetch failed, falling back to local.", err);
            }
        }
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
        const bids = parseBidDataCSV(csvText);
        if (bids.length === 0) return;

        if (isSupabaseConfigured()) {
            const snapshotDate = new Date().toISOString();
            const periods = Array.from(new Set(bids.map(b => b.period)));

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
        const aeData = parseAECSV(csvText);
        if (aeData.length === 0) return;

        if (isSupabaseConfigured()) {
            const awardDates = Array.from(new Set(aeData.map(d => d.awardDate)));

            for (const date of awardDates) {
                const parsedDate = this.parseAwardDate(date);
                if (!parsedDate) {
                    console.error(`Could not parse award date: ${date}`);
                    continue;
                }
                const isoDate = parsedDate.toISOString().split('T')[0];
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
            }).filter(d => d.award_date !== null);

            const BATCH_SIZE = 1000;
            for (let i = 0; i < dbPayload.length; i += BATCH_SIZE) {
                const batch = dbPayload.slice(i, i + BATCH_SIZE);
                const { error } = await supabase.from('ae_awards').insert(batch);
                if (error) console.error("Error inserting AE batch:", error);
            }
        }
    }

    async normalizePilotsTable() {
        if (!isSupabaseConfigured()) throw new Error('Supabase not configured');

        // Fetch ALL pilot rows with their internal row id + employee_id
        const allRows = await this.fetchAllRows('pilots', null, null, 'id, employee_id');
        console.log(`[normalizePilots] Fetched ${allRows.length} total pilot rows`);

        const shortRows = allRows.filter(r => {
            const s = String(r.employee_id ?? '').trim();
            return s.length > 0 && s.length < 6 && /^\d+$/.test(s);
        });

        console.log(`[normalizePilots] Found ${shortRows.length} rows with short employee_id`);
        if (shortRows.length === 0) {
            return { rowsFixed: 0, rowsVerified: 0, sampleFixed: [] };
        }

        let rowsFixed = 0;
        let rowsVerified = 0;
        const failures = [];
        const sampleFixed = [];

        for (const row of shortRows) {
            const paddedId = String(row.employee_id).trim().padStart(6, '0');

            // Update by internal row id (not by employee_id) to avoid any type/matching issues
            const { error: updateError } = await supabase
                .from('pilots')
                .update({ employee_id: paddedId })
                .eq('id', row.id);

            if (updateError) {
                console.error(`[normalizePilots] Update failed for row id=${row.id}: ${updateError.message}`);
                failures.push(`row ${row.id}: ${updateError.message}`);
                continue;
            }

            // Read back to verify the update actually persisted
            const { data: check, error: checkError } = await supabase
                .from('pilots')
                .select('employee_id')
                .eq('id', row.id)
                .single();

            if (checkError || !check) {
                console.warn(`[normalizePilots] Could not verify row id=${row.id}`);
            } else if (check.employee_id === paddedId) {
                rowsVerified++;
                console.log(`[normalizePilots] ✓ row ${row.id}: ${row.employee_id} → ${paddedId}`);
            } else {
                console.warn(`[normalizePilots] ✗ row ${row.id}: update did not persist (still: ${check.employee_id})`);
                failures.push(`row ${row.id}: update did not persist (value still ${check.employee_id})`);
                continue;
            }

            rowsFixed++;
            if (sampleFixed.length < 5) sampleFixed.push(`${row.employee_id} → ${paddedId}`);
        }

        if (failures.length > 0) {
            throw new Error(
                `Fixed ${rowsFixed}/${shortRows.length} rows. ${failures.length} failure(s):\n${failures.slice(0, 5).join('\n')}`
            );
        }

        return { rowsFixed, rowsVerified, sampleFixed };
    }

    async normalizeEmployeeIds() {
        if (!isSupabaseConfigured()) throw new Error('Supabase not configured');

        const TABLES = ['pilots', 'projections', 'bid_data', 'ae_awards'];
        let idsFixed = 0;
        const failures = [];

        for (const table of TABLES) {
            let allData;
            try {
                allData = await this.fetchAllRows(table, null, null, 'employee_id');
            } catch (err) {
                console.error(`[normalizeEmployeeIds] Failed to fetch ${table}:`, err);
                failures.push(`fetch ${table}: ${err.message}`);
                continue;
            }

            const shortIds = Array.from(new Set(
                (allData || [])
                    .map(r => r.employee_id)
                    .filter(id => {
                        const s = String(id ?? '').trim();
                        return s.length > 0 && s.length < 6 && /^\d+$/.test(s);
                    })
            ));

            console.log(`[normalizeEmployeeIds] ${table}: found ${shortIds.length} short ID(s) to pad`);

            for (const shortId of shortIds) {
                const paddedId = String(shortId).trim().padStart(6, '0');
                const { error: updateError } = await supabase
                    .from(table)
                    .update({ employee_id: paddedId })
                    .eq('employee_id', shortId);

                if (updateError) {
                    console.error(`[normalizeEmployeeIds] Failed to update ${table} ${shortId}:`, updateError);
                    failures.push(`update ${table} ${shortId}: ${updateError.message}`);
                } else {
                    idsFixed++;
                    console.log(`[normalizeEmployeeIds] ${table}: ${shortId} → ${paddedId}`);
                }
            }
        }

        if (failures.length > 0) {
            throw new Error(
                `Completed with errors (${idsFixed} ID(s) fixed). Failures:\n${failures.join('\n')}`
            );
        }

        return { tablesUpdated: TABLES.length, idsFixed };
    }

    parseAwardDate(dateStr) {
        const match = dateStr.match(/^(\d{1,2})([A-Za-z]{3})(\d{2,4})$/);
        if (!match) return null;
        const day = parseInt(match[1], 10);
        const monthStr = match[2].toUpperCase();
        let year = parseInt(match[3], 10);
        if (year < 100) year += 2000;
        const months = {
            JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5,
            JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11
        };
        return new Date(Date.UTC(year, months[monthStr], day));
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
