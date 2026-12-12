package handlers

import (
	"fmt"
	"net/http"
	"starter/backend/database"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/xuri/excelize/v2"
)

const billingEffectiveDateSQL = "COALESCE(b.paid_at, b.finalized_at, b.generated_at, b.created_at)"

func billingStatusFilterSQL() string {
	return "b.status IN ('pending', 'partial', 'paid')"
}

func billingPaymentMethodCaseSQL(column string) string {
	return fmt.Sprintf(`
		CASE
			WHEN %s = 'bpjs' THEN 'BPJS'
			WHEN %s = 'cash' THEN 'Umum/Cash'
			WHEN %s = 'insurance' THEN 'Asuransi'
			WHEN %s = 'debit' THEN 'Debit'
			WHEN %s = 'credit' THEN 'Kredit'
			WHEN %s = 'transfer' THEN 'Transfer'
			ELSE COALESCE(%s, 'Lainnya')
		END
	`, column, column, column, column, column, column, column)
}

// ====================================================================
// CATEGORY C: LAPORAN KEUANGAN / BILLING
// ====================================================================

// --- C1: Pendapatan Harian ---

type RevenueRow struct {
	Tanggal       string  `json:"tanggal"`
	TotalTagihan  float64 `json:"total_tagihan"`
	TotalBayar    float64 `json:"total_bayar"`
	TotalPiutang  float64 `json:"total_piutang"`
	JumlahBilling int64   `json:"jumlah_billing"`
}

func ReportDailyRevenue(c *gin.Context) {
	dr := ParseDateRange(c)
	db := database.DB

	var rows []RevenueRow
	db.Raw(fmt.Sprintf(`
		SELECT
			TO_CHAR(%s, 'YYYY-MM-DD') AS tanggal,
			COALESCE(SUM(b.final_amount), 0) AS total_tagihan,
			COALESCE(SUM(b.paid_amount), 0) AS total_bayar,
			COALESCE(SUM(b.remaining_amount), 0) AS total_piutang,
			COUNT(*) AS jumlah_billing
		FROM billings b
		WHERE b.deleted_at IS NULL AND %s
		  AND %s BETWEEN ? AND ?
		GROUP BY tanggal ORDER BY tanggal
	`, billingEffectiveDateSQL, billingStatusFilterSQL(), billingEffectiveDateSQL), dr.StartDate, dr.EndDate).Scan(&rows)

	if IsExcelExport(c) {
		f, styles, _ := NewExcelFile("Pendapatan Harian")
		sheet := "Pendapatan Harian"
		headers := []string{"Tanggal", "Total Tagihan", "Total Bayar", "Total Piutang", "Jumlah Billing"}
		WriteExcelHeader(f, sheet, headers, styles.HeaderStyle)
		for i, row := range rows {
			r := i + 2
			f.SetCellValue(sheet, fmt.Sprintf("A%d", r), row.Tanggal)
			f.SetCellValue(sheet, fmt.Sprintf("B%d", r), row.TotalTagihan)
			f.SetCellValue(sheet, fmt.Sprintf("C%d", r), row.TotalBayar)
			f.SetCellValue(sheet, fmt.Sprintf("D%d", r), row.TotalPiutang)
			f.SetCellValue(sheet, fmt.Sprintf("E%d", r), row.JumlahBilling)
			for col := 2; col <= 4; col++ {
				cell, _ := excelize.CoordinatesToCellName(col, r)
				f.SetCellStyle(sheet, cell, cell, styles.MoneyStyle)
			}
		}
		f.SetColWidth(sheet, "A", "A", 14)
		f.SetColWidth(sheet, "B", "D", 18)
		f.SetColWidth(sheet, "E", "E", 15)
		SendExcel(c, f, "laporan_pendapatan_harian")
		return
	}

	// Add summary
	var summary struct {
		TotalTagihan  float64 `json:"total_tagihan"`
		TotalBayar    float64 `json:"total_bayar"`
		TotalPiutang  float64 `json:"total_piutang"`
		JumlahBilling int64   `json:"jumlah_billing"`
	}
	db.Raw(fmt.Sprintf(`
		SELECT COALESCE(SUM(final_amount),0) AS total_tagihan,
			COALESCE(SUM(paid_amount),0) AS total_bayar,
			COALESCE(SUM(remaining_amount),0) AS total_piutang,
			COUNT(*) AS jumlah_billing
		FROM billings b
		WHERE b.deleted_at IS NULL AND %s
		  AND %s BETWEEN ? AND ?
	`, billingStatusFilterSQL(), billingEffectiveDateSQL), dr.StartDate, dr.EndDate).Scan(&summary)

	c.JSON(http.StatusOK, gin.H{"data": rows, "summary": summary})
}

// --- C2: Pendapatan Per Metode Bayar ---

type RevenueByPaymentRow struct {
	MetodeBayar  string  `json:"metode_bayar"`
	TotalTagihan float64 `json:"total_tagihan"`
	TotalBayar   float64 `json:"total_bayar"`
	Jumlah       int64   `json:"jumlah"`
}

func ReportRevenueByPayment(c *gin.Context) {
	dr := ParseDateRange(c)
	db := database.DB

	var rows []RevenueByPaymentRow
	db.Raw(fmt.Sprintf(`
		SELECT
			%s AS metode_bayar,
			COALESCE(SUM(b.final_amount), 0) AS total_tagihan,
			COALESCE(SUM(b.paid_amount), 0) AS total_bayar,
			COUNT(*) AS jumlah
		FROM billings b
		WHERE b.deleted_at IS NULL AND %s
		  AND %s BETWEEN ? AND ?
		GROUP BY metode_bayar ORDER BY total_bayar DESC
	`, billingPaymentMethodCaseSQL("b.payment_method"), billingStatusFilterSQL(), billingEffectiveDateSQL), dr.StartDate, dr.EndDate).Scan(&rows)

	if IsExcelExport(c) {
		f, styles, _ := NewExcelFile("Pendapatan Per Metode Bayar")
		sheet := "Pendapatan Per Metode Bayar"
		headers := []string{"Metode Bayar", "Total Tagihan", "Total Bayar", "Jumlah"}
		WriteExcelHeader(f, sheet, headers, styles.HeaderStyle)
		for i, row := range rows {
			r := i + 2
			f.SetCellValue(sheet, fmt.Sprintf("A%d", r), row.MetodeBayar)
			f.SetCellValue(sheet, fmt.Sprintf("B%d", r), row.TotalTagihan)
			f.SetCellValue(sheet, fmt.Sprintf("C%d", r), row.TotalBayar)
			f.SetCellValue(sheet, fmt.Sprintf("D%d", r), row.Jumlah)
			for col := 2; col <= 3; col++ {
				cell, _ := excelize.CoordinatesToCellName(col, r)
				f.SetCellStyle(sheet, cell, cell, styles.MoneyStyle)
			}
		}
		f.SetColWidth(sheet, "A", "A", 18)
		f.SetColWidth(sheet, "B", "C", 18)
		f.SetColWidth(sheet, "D", "D", 12)
		SendExcel(c, f, "laporan_pendapatan_per_metode_bayar")
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": rows})
}

// --- C3: Pendapatan Per Ruangan ---

type RevenueByRoomRow struct {
	NamaRuangan  string  `json:"nama_ruangan"`
	ServiceType  string  `json:"service_type"`
	TotalTagihan float64 `json:"total_tagihan"`
	TotalBayar   float64 `json:"total_bayar"`
	Jumlah       int64   `json:"jumlah"`
}

func ReportRevenueByRoom(c *gin.Context) {
	dr := ParseDateRange(c)
	db := database.DB

	var rows []RevenueByRoomRow
	db.Raw(fmt.Sprintf(`
		SELECT rm.name AS nama_ruangan,
			CASE
				WHEN rm.service_type = 'rawat_jalan' THEN 'Rawat Jalan'
				WHEN rm.service_type = 'rawat_inap' THEN 'Rawat Inap'
				WHEN rm.service_type = 'gawat_darurat' THEN 'Gawat Darurat'
				WHEN rm.service_type = 'penunjang' THEN 'Penunjang'
				ELSE COALESCE(rm.service_type, '-')
			END AS service_type,
			COALESCE(SUM(b.final_amount), 0) AS total_tagihan,
			COALESCE(SUM(b.paid_amount), 0) AS total_bayar,
			COUNT(*) AS jumlah
		FROM billings b
		JOIN visits v ON v.id = b.visit_id
		JOIN rooms rm ON rm.id = v.room_id
		WHERE b.deleted_at IS NULL AND %s
		  AND %s BETWEEN ? AND ?
		GROUP BY rm.name, rm.service_type ORDER BY total_tagihan DESC
	`, billingStatusFilterSQL(), billingEffectiveDateSQL), dr.StartDate, dr.EndDate).Scan(&rows)

	if IsExcelExport(c) {
		f, styles, _ := NewExcelFile("Pendapatan Per Ruangan")
		sheet := "Pendapatan Per Ruangan"
		headers := []string{"Nama Ruangan", "Tipe Layanan", "Total Tagihan", "Total Bayar", "Jumlah"}
		WriteExcelHeader(f, sheet, headers, styles.HeaderStyle)
		for i, row := range rows {
			r := i + 2
			f.SetCellValue(sheet, fmt.Sprintf("A%d", r), row.NamaRuangan)
			f.SetCellValue(sheet, fmt.Sprintf("B%d", r), row.ServiceType)
			f.SetCellValue(sheet, fmt.Sprintf("C%d", r), row.TotalTagihan)
			f.SetCellValue(sheet, fmt.Sprintf("D%d", r), row.TotalBayar)
			f.SetCellValue(sheet, fmt.Sprintf("E%d", r), row.Jumlah)
			for col := 3; col <= 4; col++ {
				cell, _ := excelize.CoordinatesToCellName(col, r)
				f.SetCellStyle(sheet, cell, cell, styles.MoneyStyle)
			}
		}
		f.SetColWidth(sheet, "A", "A", 30)
		f.SetColWidth(sheet, "B", "B", 15)
		f.SetColWidth(sheet, "C", "D", 18)
		f.SetColWidth(sheet, "E", "E", 10)
		SendExcel(c, f, "laporan_pendapatan_per_ruangan")
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": rows})
}

// --- C4: Pendapatan Per Dokter ---

type RevenueByDoctorRow struct {
	NamaDokter   string  `json:"nama_dokter"`
	Spesialisasi string  `json:"spesialisasi"`
	TotalTagihan float64 `json:"total_tagihan"`
	TotalBayar   float64 `json:"total_bayar"`
	Jumlah       int64   `json:"jumlah"`
}

func ReportRevenueByDoctor(c *gin.Context) {
	dr := ParseDateRange(c)
	db := database.DB

	var rows []RevenueByDoctorRow
	db.Raw(fmt.Sprintf(`
		SELECT e.nama_lengkap AS nama_dokter,
			COALESCE(e.spesialisasi, '-') AS spesialisasi,
			COALESCE(SUM(b.final_amount), 0) AS total_tagihan,
			COALESCE(SUM(b.paid_amount), 0) AS total_bayar,
			COUNT(*) AS jumlah
		FROM billings b
		JOIN visits v ON v.id = b.visit_id
		JOIN employees e ON e.id = v.doctor_id
		WHERE b.deleted_at IS NULL AND %s
		  AND %s BETWEEN ? AND ? AND v.doctor_id IS NOT NULL
		GROUP BY e.nama_lengkap, e.spesialisasi ORDER BY total_tagihan DESC
	`, billingStatusFilterSQL(), billingEffectiveDateSQL), dr.StartDate, dr.EndDate).Scan(&rows)

	if IsExcelExport(c) {
		f, styles, _ := NewExcelFile("Pendapatan Per Dokter")
		sheet := "Pendapatan Per Dokter"
		headers := []string{"Nama Dokter", "Spesialisasi", "Total Tagihan", "Total Bayar", "Jumlah"}
		WriteExcelHeader(f, sheet, headers, styles.HeaderStyle)
		for i, row := range rows {
			r := i + 2
			f.SetCellValue(sheet, fmt.Sprintf("A%d", r), row.NamaDokter)
			f.SetCellValue(sheet, fmt.Sprintf("B%d", r), row.Spesialisasi)
			f.SetCellValue(sheet, fmt.Sprintf("C%d", r), row.TotalTagihan)
			f.SetCellValue(sheet, fmt.Sprintf("D%d", r), row.TotalBayar)
			f.SetCellValue(sheet, fmt.Sprintf("E%d", r), row.Jumlah)
			for col := 3; col <= 4; col++ {
				cell, _ := excelize.CoordinatesToCellName(col, r)
				f.SetCellStyle(sheet, cell, cell, styles.MoneyStyle)
			}
		}
		f.SetColWidth(sheet, "A", "A", 30)
		f.SetColWidth(sheet, "B", "B", 20)
		f.SetColWidth(sheet, "C", "D", 18)
		f.SetColWidth(sheet, "E", "E", 10)
		SendExcel(c, f, "laporan_pendapatan_per_dokter")
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": rows})
}

// --- C5: Piutang Pasien ---

type ReceivablesRow struct {
	BillingNumber string  `json:"billing_number"`
	NamaPasien    string  `json:"nama_pasien"`
	NoRM          string  `json:"no_rm"`
	MetodeBayar   string  `json:"metode_bayar"`
	TotalTagihan  float64 `json:"total_tagihan"`
	TotalBayar    float64 `json:"total_bayar"`
	SisaPiutang   float64 `json:"sisa_piutang"`
	TglBilling    string  `json:"tgl_billing"`
	UmurHari      int     `json:"umur_hari"`
	Status        string  `json:"status"`
}

func ReportReceivables(c *gin.Context) {
	db := database.DB

	var rows []ReceivablesRow
	db.Raw(fmt.Sprintf(`
		SELECT b.billing_number,
			COALESCE(p.nama_lengkap, '-') AS nama_pasien,
			COALESCE(p.no_rm, '-') AS no_rm,
			%s AS metode_bayar,
			b.final_amount AS total_tagihan,
			b.paid_amount AS total_bayar,
			b.remaining_amount AS sisa_piutang,
			TO_CHAR(%s, 'YYYY-MM-DD') AS tgl_billing,
			GREATEST(DATE_PART('day', NOW() - %s), 0)::int AS umur_hari,
			b.status
		FROM billings b
		JOIN registrations r ON r.id = b.registration_id
		JOIN patients p ON p.id = r.patient_id
		WHERE b.deleted_at IS NULL AND b.remaining_amount > 0
		  AND b.status IN ('pending', 'partial')
		ORDER BY b.remaining_amount DESC
	`, billingPaymentMethodCaseSQL("b.payment_method"), billingEffectiveDateSQL, billingEffectiveDateSQL)).Scan(&rows)

	if IsExcelExport(c) {
		f, styles, _ := NewExcelFile("Piutang Pasien")
		sheet := "Piutang Pasien"
		headers := []string{"No Billing", "Nama Pasien", "No RM", "Metode Bayar", "Total Tagihan", "Total Bayar", "Sisa Piutang", "Tgl Billing", "Umur Hari", "Status"}
		WriteExcelHeader(f, sheet, headers, styles.HeaderStyle)
		for i, row := range rows {
			r := i + 2
			f.SetCellValue(sheet, fmt.Sprintf("A%d", r), row.BillingNumber)
			f.SetCellValue(sheet, fmt.Sprintf("B%d", r), row.NamaPasien)
			f.SetCellValue(sheet, fmt.Sprintf("C%d", r), row.NoRM)
			f.SetCellValue(sheet, fmt.Sprintf("D%d", r), row.MetodeBayar)
			f.SetCellValue(sheet, fmt.Sprintf("E%d", r), row.TotalTagihan)
			f.SetCellValue(sheet, fmt.Sprintf("F%d", r), row.TotalBayar)
			f.SetCellValue(sheet, fmt.Sprintf("G%d", r), row.SisaPiutang)
			f.SetCellValue(sheet, fmt.Sprintf("H%d", r), row.TglBilling)
			f.SetCellValue(sheet, fmt.Sprintf("I%d", r), row.UmurHari)
			f.SetCellValue(sheet, fmt.Sprintf("J%d", r), row.Status)
			for col := 5; col <= 7; col++ {
				cell, _ := excelize.CoordinatesToCellName(col, r)
				f.SetCellStyle(sheet, cell, cell, styles.MoneyStyle)
			}
		}
		f.SetColWidth(sheet, "A", "A", 20)
		f.SetColWidth(sheet, "B", "B", 25)
		f.SetColWidth(sheet, "C", "D", 14)
		f.SetColWidth(sheet, "E", "G", 18)
		f.SetColWidth(sheet, "H", "J", 14)
		SendExcel(c, f, "laporan_piutang_pasien")
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": rows})
}

// --- C6: Rincian Billing Item Per Tipe ---

type BillingItemTypeRow struct {
	ItemType   string  `json:"item_type"`
	Jumlah     int64   `json:"jumlah"`
	TotalNilai float64 `json:"total_nilai"`
}

func ReportBillingByItemType(c *gin.Context) {
	dr := ParseDateRange(c)
	db := database.DB

	var rows []BillingItemTypeRow
	db.Raw(fmt.Sprintf(`
		SELECT
			CASE
				WHEN bi.item_type = 'registration' THEN 'Pendaftaran'
				WHEN bi.item_type = 'procedure' THEN 'Tindakan'
				WHEN bi.item_type = 'radiology' THEN 'Radiologi'
				WHEN bi.item_type = 'laboratory' THEN 'Laboratorium'
				WHEN bi.item_type = 'consultation' THEN 'Konsultasi'
				WHEN bi.item_type = 'medicine' THEN 'Obat'
				WHEN bi.item_type = 'room' THEN 'Kamar'
				ELSE 'Lainnya'
			END AS item_type,
			COUNT(*) AS jumlah,
			COALESCE(SUM(bi.subtotal), 0) AS total_nilai
		FROM billing_items bi
		JOIN billings b ON b.id = bi.billing_id
		WHERE bi.deleted_at IS NULL AND b.deleted_at IS NULL AND %s
		  AND %s BETWEEN ? AND ?
		GROUP BY bi.item_type ORDER BY total_nilai DESC
	`, billingStatusFilterSQL(), billingEffectiveDateSQL), dr.StartDate, dr.EndDate).Scan(&rows)

	if IsExcelExport(c) {
		f, styles, _ := NewExcelFile("Billing Per Tipe")
		sheet := "Billing Per Tipe"
		headers := []string{"Tipe Item", "Jumlah", "Total Nilai"}
		WriteExcelHeader(f, sheet, headers, styles.HeaderStyle)
		for i, row := range rows {
			r := i + 2
			f.SetCellValue(sheet, fmt.Sprintf("A%d", r), row.ItemType)
			f.SetCellValue(sheet, fmt.Sprintf("B%d", r), row.Jumlah)
			f.SetCellValue(sheet, fmt.Sprintf("C%d", r), row.TotalNilai)
			cell, _ := excelize.CoordinatesToCellName(3, r)
			f.SetCellStyle(sheet, cell, cell, styles.MoneyStyle)
		}
		f.SetColWidth(sheet, "A", "A", 18)
		f.SetColWidth(sheet, "B", "B", 12)
		f.SetColWidth(sheet, "C", "C", 18)
		SendExcel(c, f, "laporan_billing_per_tipe")
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": rows})
}

// --- C7: Laporan Kasir Per Shift (Rinci per Shift & Daftar Pasien) ---

type CashierShiftPaymentItem struct {
	ShiftID       uint    `json:"shift_id"`
	PaymentID     uint    `json:"payment_id"`
	PaymentNumber string  `json:"payment_number"`
	BillingNumber string  `json:"billing_number"`
	WaktuBayar    string  `json:"waktu_bayar"`
	NoRM          string  `json:"no_rm"`
	NamaPasien    string  `json:"nama_pasien"`
	NamaUnit      string  `json:"nama_unit"`
	MetodeBayar   string  `json:"metode_bayar"`
	Nominal       float64 `json:"nominal"`
}

type CashierShiftReportRow struct {
	ShiftID         uint                      `gorm:"column:shift_id" json:"shift_id"`
	NamaKasir       string                    `gorm:"column:nama_kasir" json:"nama_kasir"`
	WaktuMulai      string                    `gorm:"column:waktu_mulai" json:"waktu_mulai"`
	WaktuSelesai    string                    `gorm:"column:waktu_selesai" json:"waktu_selesai"`
	Status          string                    `gorm:"column:status" json:"status"`
	SaldoAwal       float64                   `gorm:"column:saldo_awal" json:"saldo_awal"`
	JumlahTransaksi int64                     `gorm:"column:jumlah_transaksi" json:"jumlah_transaksi"`
	TotalTunai      float64                   `gorm:"column:total_tunai" json:"total_tunai"`
	TotalNonTunai   float64                   `gorm:"column:total_non_tunai" json:"total_non_tunai"`
	TotalBPJS       float64                   `gorm:"column:total_bpjs" json:"total_bpjs"`
	TotalAsuransi   float64                   `gorm:"column:total_asuransi" json:"total_asuransi"`
	TotalPenerimaan float64                   `gorm:"column:total_penerimaan" json:"total_penerimaan"`
	Items           []CashierShiftPaymentItem `gorm:"-" json:"items"`
}

type CashierOption struct {
	ID   uint   `json:"id"`
	Name string `json:"name"`
}

func getShiftCashierOptions() []CashierOption {
	var list []CashierOption
	database.DB.Raw(`
		SELECT DISTINCT u.id AS id, COALESCE(NULLIF(u.full_name, ''), u.username, '-') AS name
		FROM cashier_shifts cs
		JOIN users u ON u.id = cs.cashier_id
		WHERE cs.deleted_at IS NULL
		ORDER BY name ASC
	`).Scan(&list)
	if list == nil {
		list = []CashierOption{}
	}
	return list
}

func ReportBillingByShift(c *gin.Context) {
	dr := ParseDateRange(c)
	db := database.DB
	cashierID := c.Query("cashier_id")

	whereClause := "cs.deleted_at IS NULL AND cs.start_time BETWEEN ? AND ?"
	args := []interface{}{dr.StartDate, dr.EndDate}
	if cashierID != "" && cashierID != "all" {
		whereClause += " AND cs.cashier_id = ?"
		args = append(args, cashierID)
	}

	var rows []CashierShiftReportRow
	db.Raw(fmt.Sprintf(`
		SELECT
			cs.id AS shift_id,
			COALESCE(NULLIF(u.full_name, ''), u.username, '-') AS nama_kasir,
			TO_CHAR(cs.start_time AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu_mulai,
			COALESCE(TO_CHAR(cs.end_time AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI'), 'Masih Aktif') AS waktu_selesai,
			cs.status AS status,
			COALESCE(cs.opening_balance, 0) AS saldo_awal,
			COUNT(bp.id) AS jumlah_transaksi,
			COALESCE(SUM(CASE WHEN bp.payment_method = 'cash' THEN bp.amount ELSE 0 END), 0) AS total_tunai,
			COALESCE(SUM(CASE WHEN bp.payment_method IN ('debit', 'credit', 'transfer', 'qris', 'card') THEN bp.amount ELSE 0 END), 0) AS total_non_tunai,
			COALESCE(SUM(CASE WHEN bp.payment_method = 'bpjs' THEN bp.amount ELSE 0 END), 0) AS total_bpjs,
			COALESCE(SUM(CASE WHEN bp.payment_method = 'insurance' THEN bp.amount ELSE 0 END), 0) AS total_asuransi,
			COALESCE(SUM(bp.amount), 0) AS total_penerimaan
		FROM cashier_shifts cs
		LEFT JOIN users u ON u.id = cs.cashier_id
		LEFT JOIN billing_payments bp ON bp.cashier_shift_id = cs.id AND bp.deleted_at IS NULL AND bp.status = 'completed'
		WHERE %s
		GROUP BY cs.id, u.full_name, u.username, cs.start_time, cs.end_time, cs.status, cs.opening_balance
		ORDER BY cs.start_time DESC, cs.id DESC
	`, whereClause), args...).Scan(&rows)

	var allItems []CashierShiftPaymentItem
	if len(rows) > 0 {
		shiftIDs := make([]uint, 0, len(rows))
		for _, r := range rows {
			shiftIDs = append(shiftIDs, r.ShiftID)
		}
		db.Raw(fmt.Sprintf(`
			SELECT
				bp.cashier_shift_id AS shift_id,
				bp.id AS payment_id,
				bp.payment_number AS payment_number,
				b.billing_number AS billing_number,
				TO_CHAR(bp.payment_date AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI') AS waktu_bayar,
				CASE
					WHEN b.billing_source = 'pharmacy_otc' THEN 'OTC'
					ELSE COALESCE(p.no_rm, '-')
				END AS no_rm,
				CASE
					WHEN b.billing_source = 'pharmacy_otc' THEN COALESCE(NULLIF(b.customer_name, ''), 'Pembeli Umum')
					ELSE COALESCE(p.nama_lengkap, '-')
				END AS nama_pasien,
				COALESCE(rm.name, CASE WHEN b.billing_source = 'pharmacy_otc' THEN 'Apotek (Penjualan Langsung)' ELSE '-' END) AS nama_unit,
				%s AS metode_bayar,
				bp.amount AS nominal
			FROM billing_payments bp
			JOIN billings b ON b.id = bp.billing_id AND b.deleted_at IS NULL
			LEFT JOIN registrations reg ON reg.id = b.registration_id AND reg.deleted_at IS NULL
			LEFT JOIN patients p ON p.id = reg.patient_id AND p.deleted_at IS NULL
			LEFT JOIN visits v ON v.id = b.visit_id AND v.deleted_at IS NULL
			LEFT JOIN rooms rm ON rm.id = v.room_id
			WHERE bp.deleted_at IS NULL
			  AND bp.status = 'completed'
			  AND bp.cashier_shift_id IN ?
			ORDER BY bp.payment_date ASC, bp.id ASC
		`, billingPaymentMethodCaseSQL("bp.payment_method")), shiftIDs).Scan(&allItems)

		itemsByShift := make(map[uint][]CashierShiftPaymentItem)
		for _, it := range allItems {
			itemsByShift[it.ShiftID] = append(itemsByShift[it.ShiftID], it)
		}
		for i := range rows {
			rows[i].Items = itemsByShift[rows[i].ShiftID]
			if rows[i].Items == nil {
				rows[i].Items = []CashierShiftPaymentItem{}
			}
		}
	}

	if IsExcelExport(c) {
		f, styles, _ := NewExcelFile("Kasir Per Shift")
		sheet := "Kasir Per Shift"
		headers := []string{"ID Shift", "Kasir", "Mulai Shift", "Selesai Shift", "Waktu Bayar", "No. Billing", "No. Pembayaran", "No. RM", "Nama Pasien", "Unit / Ruangan", "Metode Bayar", "Nominal"}
		WriteExcelHeader(f, sheet, headers, styles.HeaderStyle)
		r := 2
		for _, shift := range rows {
			if len(shift.Items) == 0 {
				f.SetCellValue(sheet, fmt.Sprintf("A%d", r), shift.ShiftID)
				f.SetCellValue(sheet, fmt.Sprintf("B%d", r), shift.NamaKasir)
				f.SetCellValue(sheet, fmt.Sprintf("C%d", r), shift.WaktuMulai)
				f.SetCellValue(sheet, fmt.Sprintf("D%d", r), shift.WaktuSelesai)
				f.SetCellValue(sheet, fmt.Sprintf("E%d", r), "-")
				f.SetCellValue(sheet, fmt.Sprintf("F%d", r), "-")
				f.SetCellValue(sheet, fmt.Sprintf("G%d", r), "-")
				f.SetCellValue(sheet, fmt.Sprintf("H%d", r), "-")
				f.SetCellValue(sheet, fmt.Sprintf("I%d", r), "Belum ada transaksi")
				f.SetCellValue(sheet, fmt.Sprintf("J%d", r), "-")
				f.SetCellValue(sheet, fmt.Sprintf("K%d", r), "-")
				f.SetCellValue(sheet, fmt.Sprintf("L%d", r), 0)
				cell, _ := excelize.CoordinatesToCellName(12, r)
				f.SetCellStyle(sheet, cell, cell, styles.MoneyStyle)
				r++
				continue
			}
			for _, it := range shift.Items {
				f.SetCellValue(sheet, fmt.Sprintf("A%d", r), shift.ShiftID)
				f.SetCellValue(sheet, fmt.Sprintf("B%d", r), shift.NamaKasir)
				f.SetCellValue(sheet, fmt.Sprintf("C%d", r), shift.WaktuMulai)
				f.SetCellValue(sheet, fmt.Sprintf("D%d", r), shift.WaktuSelesai)
				f.SetCellValue(sheet, fmt.Sprintf("E%d", r), it.WaktuBayar)
				f.SetCellValue(sheet, fmt.Sprintf("F%d", r), it.BillingNumber)
				f.SetCellValue(sheet, fmt.Sprintf("G%d", r), it.PaymentNumber)
				f.SetCellValue(sheet, fmt.Sprintf("H%d", r), it.NoRM)
				f.SetCellValue(sheet, fmt.Sprintf("I%d", r), it.NamaPasien)
				f.SetCellValue(sheet, fmt.Sprintf("J%d", r), it.NamaUnit)
				f.SetCellValue(sheet, fmt.Sprintf("K%d", r), it.MetodeBayar)
				f.SetCellValue(sheet, fmt.Sprintf("L%d", r), it.Nominal)
				cell, _ := excelize.CoordinatesToCellName(12, r)
				f.SetCellStyle(sheet, cell, cell, styles.MoneyStyle)
				r++
			}
		}
		f.SetColWidth(sheet, "A", "A", 10)
		f.SetColWidth(sheet, "B", "B", 22)
		f.SetColWidth(sheet, "C", "E", 17)
		f.SetColWidth(sheet, "F", "G", 19)
		f.SetColWidth(sheet, "H", "H", 12)
		f.SetColWidth(sheet, "I", "J", 24)
		f.SetColWidth(sheet, "K", "K", 14)
		f.SetColWidth(sheet, "L", "L", 16)
		SendExcel(c, f, "laporan_kasir_per_shift")
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": rows, "cashiers": getShiftCashierOptions()})
}

// --- C8: Laporan Pendapatan Per Unit / Ruangan (Komponen Tarif) ---

type CashierShiftUnitReportRow struct {
	NamaUnit       string  `gorm:"column:nama_unit" json:"nama_unit"`
	Administrasi   float64 `gorm:"column:administrasi" json:"administrasi"`
	Sarana         float64 `gorm:"column:sarana" json:"sarana"`
	BHP            float64 `gorm:"column:bhp" json:"bhp"`
	DokterOperator float64 `gorm:"column:dokter_operator" json:"dokter_operator"`
	DokterAnastesi float64 `gorm:"column:dokter_anastesi" json:"dokter_anastesi"`
	DokterLainnya  float64 `gorm:"column:dokter_lainnya" json:"dokter_lainnya"`
	PenataAnastesi float64 `gorm:"column:penata_anastesi" json:"penata_anastesi"`
	Paramedis      float64 `gorm:"column:paramedis" json:"paramedis"`
	NonMedis       float64 `gorm:"column:non_medis" json:"non_medis"`
	Kamar          float64 `gorm:"column:kamar" json:"kamar"`
	Total          float64 `gorm:"column:total" json:"total"`
}

func ReportBillingByShiftUnit(c *gin.Context) {
	dr := ParseDateRange(c)
	db := database.DB
	cashierID := c.Query("cashier_id")
	shiftID := c.Query("shift_id")

	whereClause := "bp.deleted_at IS NULL AND bp.status = 'completed' AND COALESCE(cs.start_time, bp.payment_date) BETWEEN ? AND ?"
	args := []interface{}{dr.StartDate, dr.EndDate}
	if cashierID != "" && cashierID != "all" {
		whereClause += " AND COALESCE(cs.cashier_id, bp.cashier_id) = ?"
		args = append(args, cashierID)
	}
	if shiftID != "" && shiftID != "all" {
		whereClause += " AND cs.id = ?"
		args = append(args, shiftID)
	}

	var rows []CashierShiftUnitReportRow
	db.Raw(fmt.Sprintf(`
		WITH paid_billings AS (
			SELECT DISTINCT bp.billing_id
			FROM billing_payments bp
			LEFT JOIN cashier_shifts cs ON cs.id = bp.cashier_shift_id AND cs.deleted_at IS NULL
			WHERE %s
		)
		SELECT
			COALESCE(rm.name, CASE WHEN b.billing_source = 'pharmacy_otc' THEN 'Apotek' ELSE 'Lainnya' END) AS nama_unit,
			COALESCE(SUM(bi.administrasi), 0) AS administrasi,
			COALESCE(SUM(bi.sarana), 0) AS sarana,
			COALESCE(SUM(bi.bhp), 0) + COALESCE(SUM(CASE WHEN bi.item_type = 'medicine' THEN bi.subtotal ELSE 0 END), 0) AS bhp,
			COALESCE(SUM(bi.dokter_operator), 0) AS dokter_operator,
			COALESCE(SUM(bi.dokter_anastesi), 0) AS dokter_anastesi,
			COALESCE(SUM(bi.dokter_lainnya), 0) AS dokter_lainnya,
			COALESCE(SUM(bi.penata_anastesi), 0) AS penata_anastesi,
			COALESCE(SUM(bi.paramedis), 0) AS paramedis,
			COALESCE(SUM(bi.non_medis), 0) AS non_medis,
			COALESCE(SUM(CASE WHEN bi.item_type IN ('room', 'room_charge') THEN bi.subtotal ELSE 0 END), 0) AS kamar,
			COALESCE(SUM(bi.subtotal), 0) AS total
		FROM paid_billings pb
		JOIN billings b ON b.id = pb.billing_id AND b.deleted_at IS NULL
		JOIN billing_items bi ON bi.billing_id = b.id AND bi.deleted_at IS NULL
		LEFT JOIN visits v ON v.id = COALESCE(bi.source_visit_id, b.visit_id) AND v.deleted_at IS NULL
		LEFT JOIN rooms rm ON rm.id = v.room_id
		GROUP BY COALESCE(rm.name, CASE WHEN b.billing_source = 'pharmacy_otc' THEN 'Apotek' ELSE 'Lainnya' END)
		ORDER BY total DESC, nama_unit ASC
	`, whereClause), args...).Scan(&rows)

	if IsExcelExport(c) {
		f, styles, _ := NewExcelFile("Pendapatan Per Unit")
		sheet := "Pendapatan Per Unit"
		headers := []string{
			"Ruangan",
			"Administrasi", "Sarana", "BHP", "Dokter Operator", "Dokter Anastesi",
			"Dokter Lainnya", "Penata Anastesi", "Paramedis", "Non Medis", "Kamar", "Total",
		}
		WriteExcelHeader(f, sheet, headers, styles.HeaderStyle)
		for i, row := range rows {
			r := i + 2
			f.SetCellValue(sheet, fmt.Sprintf("A%d", r), row.NamaUnit)
			f.SetCellValue(sheet, fmt.Sprintf("B%d", r), row.Administrasi)
			f.SetCellValue(sheet, fmt.Sprintf("C%d", r), row.Sarana)
			f.SetCellValue(sheet, fmt.Sprintf("D%d", r), row.BHP)
			f.SetCellValue(sheet, fmt.Sprintf("E%d", r), row.DokterOperator)
			f.SetCellValue(sheet, fmt.Sprintf("F%d", r), row.DokterAnastesi)
			f.SetCellValue(sheet, fmt.Sprintf("G%d", r), row.DokterLainnya)
			f.SetCellValue(sheet, fmt.Sprintf("H%d", r), row.PenataAnastesi)
			f.SetCellValue(sheet, fmt.Sprintf("I%d", r), row.Paramedis)
			f.SetCellValue(sheet, fmt.Sprintf("J%d", r), row.NonMedis)
			f.SetCellValue(sheet, fmt.Sprintf("K%d", r), row.Kamar)
			f.SetCellValue(sheet, fmt.Sprintf("L%d", r), row.Total)
			for col := 2; col <= 12; col++ {
				cell, _ := excelize.CoordinatesToCellName(col, r)
				f.SetCellStyle(sheet, cell, cell, styles.MoneyStyle)
			}
		}
		f.SetColWidth(sheet, "A", "A", 28)
		f.SetColWidth(sheet, "B", "L", 15)
		SendExcel(c, f, "laporan_pendapatan_per_unit")
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": rows})
}

// --- C9: Daftar Shift Kasir & Laporan Setoran Kasir Per Shift ---

func ReportCashierShiftsList(c *gin.Context) {
	cashierID := c.Query("cashier_id")
	paymentMethod := c.Query("payment_method")
	startDate := c.Query("start_date")
	endDate := c.Query("end_date")

	where := "cs.deleted_at IS NULL"
	var args []interface{}
	if cashierID != "" && cashierID != "all" {
		where += " AND cs.cashier_id = ?"
		args = append(args, cashierID)
	}
	if startDate != "" && endDate != "" {
		where += " AND cs.start_time BETWEEN ? AND ?"
		args = append(args, startDate+" 00:00:00", endDate+" 23:59:59")
	}

	payJoinFilter := "bp.cashier_shift_id = cs.id AND bp.deleted_at IS NULL AND bp.status = 'completed'"
	if paymentMethod != "" && paymentMethod != "all" {
		payJoinFilter += " AND bp.payment_method = ?"
		args = append([]interface{}{paymentMethod}, args...)
	}

	var rows []CashierShiftReportRow
	query := fmt.Sprintf(`
		SELECT
			cs.id AS shift_id,
			COALESCE(NULLIF(u.full_name, ''), u.username, '-') AS nama_kasir,
			TO_CHAR(cs.start_time AT TIME ZONE 'Asia/Jakarta', 'DD-MM-YYYY HH24:MI:SS') AS waktu_mulai,
			COALESCE(TO_CHAR(cs.end_time AT TIME ZONE 'Asia/Jakarta', 'DD-MM-YYYY HH24:MI:SS'), '') AS waktu_selesai,
			cs.status AS status,
			COALESCE(cs.opening_balance, 0) AS saldo_awal,
			COUNT(bp.id) AS jumlah_transaksi,
			COALESCE(SUM(CASE WHEN bp.payment_method = 'cash' THEN bp.amount ELSE 0 END), 0) AS total_tunai,
			COALESCE(SUM(CASE WHEN bp.payment_method IN ('debit', 'credit', 'transfer', 'qris', 'card') THEN bp.amount ELSE 0 END), 0) AS total_non_tunai,
			COALESCE(SUM(CASE WHEN bp.payment_method = 'bpjs' THEN bp.amount ELSE 0 END), 0) AS total_bpjs,
			COALESCE(SUM(CASE WHEN bp.payment_method = 'insurance' THEN bp.amount ELSE 0 END), 0) AS total_asuransi,
			COALESCE(SUM(bp.amount), 0) AS total_penerimaan
		FROM cashier_shifts cs
		LEFT JOIN users u ON u.id = cs.cashier_id
		LEFT JOIN billing_payments bp ON %s
		WHERE %s
		GROUP BY cs.id, u.full_name, u.username, cs.start_time, cs.end_time, cs.status, cs.opening_balance
		ORDER BY cs.start_time DESC, cs.id DESC
		LIMIT 100
	`, payJoinFilter, where)

	database.DB.Raw(query, args...).Scan(&rows)
	if rows == nil {
		rows = []CashierShiftReportRow{}
	}
	c.JSON(http.StatusOK, gin.H{"data": rows, "cashiers": getShiftCashierOptions()})
}

type ShiftDepositItem struct {
	BillingID     uint    `json:"billing_id"`
	NoPenNoRM     string  `json:"nopen_norm"`
	NamaPasien    string  `json:"nama_pasien"`
	UnitName      string  `json:"unit_name"`
	Tanggal       string  `json:"tanggal"`
	CaraBayar     string  `json:"cara_bayar"`
	BillingSource string  `json:"billing_source"`
	Tagihan       float64 `json:"tagihan"`
	Jaminan       float64 `json:"jaminan"`
	NonTunai      float64 `json:"non_tunai"`
	Piutang       float64 `json:"piutang"`
	Discount      float64 `json:"discount"`
	Penerimaan    float64 `json:"penerimaan"`
}

type ShiftDepositGroup struct {
	UnitName   string             `json:"unit_name"`
	Tanggal    string             `json:"tanggal"`
	CaraBayar  string             `json:"cara_bayar"`
	Items      []ShiftDepositItem `json:"items"`
	Tagihan    float64            `json:"tagihan"`
	Jaminan    float64            `json:"jaminan"`
	NonTunai   float64            `json:"non_tunai"`
	Piutang    float64            `json:"piutang"`
	Discount   float64            `json:"discount"`
	Penerimaan float64            `json:"penerimaan"`
}

type ShiftDepositSummary struct {
	TotalTagihan    float64 `json:"total_tagihan"`
	TotalJaminan    float64 `json:"total_jaminan"`
	TotalNonTunai   float64 `json:"total_non_tunai"`
	TotalPiutang    float64 `json:"total_piutang"`
	TotalDiscount   float64 `json:"total_discount"`
	TotalPenerimaan float64 `json:"total_penerimaan"`
}

type ShiftDepositData struct {
	Shift   CashierShiftReportRow `json:"shift"`
	Title   string                `json:"title"`
	Groups  []ShiftDepositGroup   `json:"groups"`
	Summary ShiftDepositSummary   `json:"summary"`
	Units   []string              `json:"units"`
}

func buildShiftDepositData(shiftID string, reportType string, paymentMethod string, unitFilter string) (*ShiftDepositData, error) {
	shiftIDNum, parseErr := strconv.Atoi(shiftID)
	if parseErr != nil || shiftIDNum <= 0 {
		return nil, fmt.Errorf("shift kasir tidak ditemukan")
	}

	var shift CashierShiftReportRow
	err := database.DB.Raw(`
		SELECT
			cs.id AS shift_id,
			COALESCE(NULLIF(u.full_name, ''), u.username, '-') AS nama_kasir,
			TO_CHAR(cs.start_time AT TIME ZONE 'Asia/Jakarta', 'DD-MM-YYYY HH24:MI:SS') AS waktu_mulai,
			COALESCE(TO_CHAR(cs.end_time AT TIME ZONE 'Asia/Jakarta', 'DD-MM-YYYY HH24:MI:SS'), 'Masih Aktif') AS waktu_selesai,
			cs.status AS status,
			COALESCE(cs.opening_balance, 0) AS saldo_awal
		FROM cashier_shifts cs
		LEFT JOIN users u ON u.id = cs.cashier_id
		WHERE cs.deleted_at IS NULL AND cs.id = ?
	`, shiftIDNum).Scan(&shift).Error
	if err != nil || shift.ShiftID == 0 {
		return nil, fmt.Errorf("shift kasir tidak ditemukan")
	}

	title := "LAPORAN SETORAN KASIR PER PASIEN"
	switch reportType {
	case "cash":
		title = "LAPORAN PENERIMAAN TUNAI KASIR"
	case "non_cash":
		title = "LAPORAN PENERIMAAN NON TUNAI KASIR"
	case "otc_cash":
		title = "LAPORAN PENERIMAAN PENJUALAN TUNAI"
	case "otc_non_cash":
		title = "LAPORAN PENERIMAAN PENJUALAN NON TUNAI"
	}

	where := "bp.deleted_at IS NULL AND bp.status = 'completed' AND bp.cashier_shift_id = ?"
	args := []interface{}{shiftIDNum}
	switch reportType {
	case "cash":
		where += " AND bp.payment_method = 'cash'"
	case "non_cash":
		where += " AND bp.payment_method IN ('debit', 'credit', 'transfer', 'qris', 'card')"
	case "otc_cash":
		where += " AND b.billing_source = 'pharmacy_otc' AND bp.payment_method = 'cash'"
	case "otc_non_cash":
		where += " AND b.billing_source = 'pharmacy_otc' AND bp.payment_method IN ('debit', 'credit', 'transfer', 'qris', 'card')"
	}

	if paymentMethod != "" && paymentMethod != "all" {
		where += " AND b.payment_method = ?"
		args = append(args, paymentMethod)
	}

	type rawShiftRow struct {
		BillingID     uint    `gorm:"column:billing_id"`
		NoPenNoRM     string  `gorm:"column:no_pen_no_rm"`
		NamaPasien    string  `gorm:"column:nama_pasien"`
		UnitName      string  `gorm:"column:unit_name"`
		Tanggal       string  `gorm:"column:tanggal"`
		CaraBayar     string  `gorm:"column:cara_bayar"`
		BillingSource string  `gorm:"column:billing_source"`
		Tagihan       float64 `gorm:"column:tagihan"`
		Discount      float64 `gorm:"column:discount"`
		Piutang       float64 `gorm:"column:piutang"`
		Jaminan       float64 `gorm:"column:jaminan"`
		NonTunai      float64 `gorm:"column:non_tunai"`
		Penerimaan    float64 `gorm:"column:penerimaan"`
	}

	var rawRows []rawShiftRow
	query := fmt.Sprintf(`
		SELECT
			b.id AS billing_id,
			CASE
				WHEN b.billing_source = 'pharmacy_otc' THEN COALESCE(b.billing_number, '-') || '/OTC'
				ELSE COALESCE(reg.registration_number, b.billing_number, '-') || '/' || COALESCE(p.no_rm, '-')
			END AS no_pen_no_rm,
			CASE
				WHEN b.billing_source = 'pharmacy_otc' THEN 'Penjualan Apotek An. ' || COALESCE(NULLIF(b.customer_name, ''), 'Pembeli Umum')
				ELSE 'Layanan pasien An. ' || COALESCE(p.nama_lengkap, '-')
			END AS nama_pasien,
			COALESCE(rm.name, CASE WHEN b.billing_source = 'pharmacy_otc' THEN 'Apotek (Penjualan Langsung)' ELSE 'Lainnya' END) AS unit_name,
			TO_CHAR(bp.payment_date AT TIME ZONE 'Asia/Jakarta', 'DD/MM/YY') AS tanggal,
			CASE
				WHEN b.payment_method = 'bpjs' THEN 'BPJS Kesehatan'
				WHEN b.payment_method = 'insurance' THEN COALESCE(NULLIF(b.insurance_name, ''), 'Asuransi')
				ELSE 'Tanpa Asuransi / Umum'
			END AS cara_bayar,
			b.billing_source AS billing_source,
			COALESCE(b.final_amount, 0) AS tagihan,
			COALESCE(b.discount_amount, 0) AS discount,
			COALESCE(b.remaining_amount, 0) AS piutang,
			COALESCE(SUM(CASE WHEN bp.payment_method IN ('bpjs', 'insurance') THEN bp.amount ELSE 0 END), 0) AS jaminan,
			COALESCE(SUM(CASE WHEN bp.payment_method IN ('debit', 'credit', 'transfer', 'qris', 'card') THEN bp.amount ELSE 0 END), 0) AS non_tunai,
			COALESCE(SUM(CASE WHEN bp.payment_method = 'cash' THEN bp.amount ELSE 0 END), 0) AS penerimaan
		FROM billing_payments bp
		JOIN billings b ON b.id = bp.billing_id AND b.deleted_at IS NULL
		LEFT JOIN registrations reg ON reg.id = b.registration_id AND reg.deleted_at IS NULL
		LEFT JOIN patients p ON p.id = reg.patient_id AND p.deleted_at IS NULL
		LEFT JOIN visits v ON v.id = b.visit_id AND v.deleted_at IS NULL
		LEFT JOIN rooms rm ON rm.id = v.room_id
		WHERE %s
		GROUP BY b.id, reg.registration_number, p.no_rm, p.nama_lengkap, b.customer_name, b.billing_number, b.billing_source, rm.name, TO_CHAR(bp.payment_date AT TIME ZONE 'Asia/Jakarta', 'DD/MM/YY'), b.payment_method, b.insurance_name, b.final_amount, b.discount_amount, b.remaining_amount
		ORDER BY unit_name ASC, tanggal ASC, cara_bayar ASC, b.id ASC
	`, where)

	database.DB.Raw(query, args...).Scan(&rawRows)

	unitSet := make(map[string]bool)
	var units []string
	groupMap := make(map[string]*ShiftDepositGroup)
	var groupOrder []string
	var summary ShiftDepositSummary

	for _, r := range rawRows {
		if !unitSet[r.UnitName] {
			unitSet[r.UnitName] = true
			units = append(units, r.UnitName)
		}
		if unitFilter != "" && unitFilter != "all" && !strings.EqualFold(r.UnitName, unitFilter) {
			continue
		}

		item := ShiftDepositItem{
			BillingID:     r.BillingID,
			NoPenNoRM:     r.NoPenNoRM,
			NamaPasien:    r.NamaPasien,
			UnitName:      r.UnitName,
			Tanggal:       r.Tanggal,
			CaraBayar:     r.CaraBayar,
			BillingSource: r.BillingSource,
			Tagihan:       r.Tagihan,
			Jaminan:       r.Jaminan,
			NonTunai:      r.NonTunai,
			Piutang:       r.Piutang,
			Discount:      r.Discount,
			Penerimaan:    r.Penerimaan,
		}

		key := r.UnitName + "|" + r.Tanggal + "|" + r.CaraBayar
		grp, exists := groupMap[key]
		if !exists {
			grp = &ShiftDepositGroup{
				UnitName:  r.UnitName,
				Tanggal:   r.Tanggal,
				CaraBayar: r.CaraBayar,
			}
			groupMap[key] = grp
			groupOrder = append(groupOrder, key)
		}
		grp.Items = append(grp.Items, item)
		grp.Tagihan += item.Tagihan
		grp.Jaminan += item.Jaminan
		grp.NonTunai += item.NonTunai
		grp.Piutang += item.Piutang
		grp.Discount += item.Discount
		grp.Penerimaan += item.Penerimaan

		summary.TotalTagihan += item.Tagihan
		summary.TotalJaminan += item.Jaminan
		summary.TotalNonTunai += item.NonTunai
		summary.TotalPiutang += item.Piutang
		summary.TotalDiscount += item.Discount
		summary.TotalPenerimaan += item.Penerimaan
	}

	groups := make([]ShiftDepositGroup, 0, len(groupOrder))
	for _, k := range groupOrder {
		groups = append(groups, *groupMap[k])
	}
	if units == nil {
		units = []string{}
	}

	return &ShiftDepositData{
		Shift:   shift,
		Title:   title,
		Groups:  groups,
		Summary: summary,
		Units:   units,
	}, nil
}

func ReportCashierShiftDeposit(c *gin.Context) {
	shiftID := c.Param("shiftId")
	reportType := c.DefaultQuery("report_type", "all")
	paymentMethod := c.DefaultQuery("payment_method", "all")
	unitFilter := c.DefaultQuery("unit", "all")

	data, err := buildShiftDepositData(shiftID, reportType, paymentMethod, unitFilter)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	if IsExcelExport(c) {
		f, styles, _ := NewExcelFile("Setoran Kasir")
		sheet := "Setoran Kasir"
		headers := []string{"Unit / Ruangan", "Tanggal", "Cara Bayar", "No", "Nopen / No.RM", "Nama Pasien", "Tagihan", "Jaminan", "Non Tunai", "Piutang", "Discount", "Penerimaan"}
		WriteExcelHeader(f, sheet, headers, styles.HeaderStyle)
		r := 2
		for _, grp := range data.Groups {
			for idx, it := range grp.Items {
				f.SetCellValue(sheet, fmt.Sprintf("A%d", r), grp.UnitName)
				f.SetCellValue(sheet, fmt.Sprintf("B%d", r), grp.Tanggal)
				f.SetCellValue(sheet, fmt.Sprintf("C%d", r), grp.CaraBayar)
				f.SetCellValue(sheet, fmt.Sprintf("D%d", r), idx+1)
				f.SetCellValue(sheet, fmt.Sprintf("E%d", r), it.NoPenNoRM)
				f.SetCellValue(sheet, fmt.Sprintf("F%d", r), it.NamaPasien)
				f.SetCellValue(sheet, fmt.Sprintf("G%d", r), it.Tagihan)
				f.SetCellValue(sheet, fmt.Sprintf("H%d", r), it.Jaminan)
				f.SetCellValue(sheet, fmt.Sprintf("I%d", r), it.NonTunai)
				f.SetCellValue(sheet, fmt.Sprintf("J%d", r), it.Piutang)
				f.SetCellValue(sheet, fmt.Sprintf("K%d", r), it.Discount)
				f.SetCellValue(sheet, fmt.Sprintf("L%d", r), it.Penerimaan)
				for col := 7; col <= 12; col++ {
					cell, _ := excelize.CoordinatesToCellName(col, r)
					f.SetCellStyle(sheet, cell, cell, styles.MoneyStyle)
				}
				r++
			}
		}
		f.SetColWidth(sheet, "A", "C", 22)
		f.SetColWidth(sheet, "D", "D", 6)
		f.SetColWidth(sheet, "E", "E", 22)
		f.SetColWidth(sheet, "F", "F", 32)
		f.SetColWidth(sheet, "G", "L", 16)
		SendExcel(c, f, fmt.Sprintf("laporan_setoran_kasir_shift_%s", shiftID))
		return
	}

	c.JSON(http.StatusOK, data)
}
