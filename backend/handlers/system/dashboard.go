package system

import (
	"net/http"
	"starter/backend/database"
	"starter/backend/models"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

type dashboardPermissionContext struct {
	permissions map[string]bool
}

func getDashboardPermissionContext(c *gin.Context) dashboardPermissionContext {
	roleValue, exists := c.Get("roleID")
	if !exists {
		return dashboardPermissionContext{permissions: map[string]bool{}}
	}

	roleID, ok := roleValue.(uint)
	if !ok || roleID == 0 {
		return dashboardPermissionContext{permissions: map[string]bool{}}
	}

	var role models.Role
	if err := database.DB.Preload("Permissions").First(&role, roleID).Error; err != nil {
		return dashboardPermissionContext{permissions: map[string]bool{}}
	}

	permissions := make(map[string]bool, len(role.Permissions))
	for _, permission := range role.Permissions {
		permissions[permission.Name] = true
	}

	return dashboardPermissionContext{permissions: permissions}
}

func (ctx dashboardPermissionContext) hasAny(permissionNames ...string) bool {
	for _, permissionName := range permissionNames {
		if ctx.permissions[permissionName] {
			return true
		}
	}
	return false
}

func (ctx dashboardPermissionContext) canSeeFrontOffice() bool {
	return ctx.hasAny("registrations.view", "visits.view", "queues.view")
}

func (ctx dashboardPermissionContext) canSeeBilling() bool {
	return ctx.hasAny("billing.view")
}

func (ctx dashboardPermissionContext) canSeeRooms() bool {
	return ctx.hasAny("rooms.view")
}

func (ctx dashboardPermissionContext) canSeePharmacy() bool {
	return ctx.hasAny("medicines.view", "room-medicines.view")
}

func (ctx dashboardPermissionContext) canSeeProcedures() bool {
	return ctx.hasAny("procedures.view", "lab_requests.view", "radiology_requests.view", "visits.view")
}

func (ctx dashboardPermissionContext) canSeePatients() bool {
	return ctx.hasAny("patients.view")
}

func (ctx dashboardPermissionContext) canSeeEmployees() bool {
	return ctx.hasAny("employees.view")
}

func (ctx dashboardPermissionContext) canSeeInventory() bool {
	return ctx.hasAny("inventories.view", "room-inventories.view")
}

// DashboardStats represents the main dashboard statistics
type DashboardStats struct {
	// Patient Statistics
	TotalPatients    int64 `json:"total_patients"`
	NewPatientsToday int64 `json:"new_patients_today"`
	NewPatientsWeek  int64 `json:"new_patients_week"`
	NewPatientsMonth int64 `json:"new_patients_month"`
	ActivePatients   int64 `json:"active_patients"`

	// Registration/Visit Statistics
	TotalRegistrations int64 `json:"total_registrations"`
	RegistrationsToday int64 `json:"registrations_today"`
	RegistrationsWeek  int64 `json:"registrations_week"`
	RegistrationsMonth int64 `json:"registrations_month"`
	OutpatientToday    int64 `json:"outpatient_today"`
	InpatientToday     int64 `json:"inpatient_today"`
	EmergencyToday     int64 `json:"emergency_today"`

	// Visit Statistics
	TotalVisits      int64 `json:"total_visits"`
	VisitsToday      int64 `json:"visits_today"`
	VisitsWeek       int64 `json:"visits_week"`
	VisitsMonth      int64 `json:"visits_month"`
	VisitsInProgress int64 `json:"visits_in_progress"`
	VisitsWaiting    int64 `json:"visits_waiting"`
	VisitsCompleted  int64 `json:"visits_completed_today"`

	// Billing Statistics
	TotalRevenue        float64 `json:"total_revenue"`
	RevenueToday        float64 `json:"revenue_today"`
	RevenueWeek         float64 `json:"revenue_week"`
	RevenueMonth        float64 `json:"revenue_month"`
	PendingBillings     int64   `json:"pending_billings"`
	PaidBillings        int64   `json:"paid_billings_today"`
	TotalBillingAmount  float64 `json:"total_billing_amount"`
	UnpaidBillingAmount float64 `json:"unpaid_billing_amount"`

	// Bed/Inpatient Statistics
	TotalBeds         int64   `json:"total_beds"`
	OccupiedBeds      int64   `json:"occupied_beds"`
	AvailableBeds     int64   `json:"available_beds"`
	BedOccupancyRate  float64 `json:"bed_occupancy_rate"`
	CurrentInpatients int64   `json:"current_inpatients"`

	// Medicine Order Statistics
	TotalMedicineOrders     int64 `json:"total_medicine_orders"`
	MedicineOrdersToday     int64 `json:"medicine_orders_today"`
	PendingMedicineOrders   int64 `json:"pending_medicine_orders"`
	CompletedMedicineOrders int64 `json:"completed_medicine_orders_today"`

	// Procedure Order Statistics
	TotalProcedureOrders   int64 `json:"total_procedure_orders"`
	ProcedureOrdersToday   int64 `json:"procedure_orders_today"`
	PendingProcedureOrders int64 `json:"pending_procedure_orders"`
	LabOrdersToday         int64 `json:"lab_orders_today"`
	RadiologyOrdersToday   int64 `json:"radiology_orders_today"`

	// Employee Statistics
	TotalEmployees  int64 `json:"total_employees"`
	TotalDoctors    int64 `json:"total_doctors"`
	TotalNurses     int64 `json:"total_nurses"`
	ActiveEmployees int64 `json:"active_employees"`

	// Room Statistics
	TotalRooms      int64 `json:"total_rooms"`
	ActiveRooms     int64 `json:"active_rooms"`
	PoliklinikRooms int64 `json:"poliklinik_rooms"`
	InpatientRooms  int64 `json:"inpatient_rooms"`

	// Inventory Statistics
	TotalInventoryItems int64 `json:"total_inventory_items"`
	LowStockItems       int64 `json:"low_stock_items"`

	// Medicine Statistics
	TotalMedicines    int64 `json:"total_medicines"`
	LowStockMedicines int64 `json:"low_stock_medicines"`
}

// DashboardTrend represents trend data for charts
type DashboardTrend struct {
	Label string  `json:"label"`
	Value float64 `json:"value"`
	Count int64   `json:"count"`
}

// DashboardCharts represents chart data
type DashboardCharts struct {
	// Registration Trends (last 7 days or 30 days)
	RegistrationTrends  []DashboardTrend `json:"registration_trends"`
	RevenueTrends       []DashboardTrend `json:"revenue_trends"`
	VisitTypeTrends     []DashboardTrend `json:"visit_type_trends"`
	PaymentMethodTrends []DashboardTrend `json:"payment_method_trends"`

	// Top Items
	TopRooms      []RoomVisitCount   `json:"top_rooms"`
	TopDoctors    []DoctorVisitCount `json:"top_doctors"`
	TopProcedures []ProcedureCount   `json:"top_procedures"`
	TopMedicines  []MedicineCount    `json:"top_medicines"`
	TopDiagnoses  []DiagnosisCount   `json:"top_diagnoses"`
}

// Supporting types for charts
type RoomVisitCount struct {
	RoomID   uint   `json:"room_id"`
	RoomName string `json:"room_name"`
	RoomCode string `json:"room_code"`
	Count    int64  `json:"count"`
}

type DoctorVisitCount struct {
	DoctorID   uint   `json:"doctor_id"`
	DoctorName string `json:"doctor_name"`
	Count      int64  `json:"count"`
}

type ProcedureCount struct {
	ProcedureID   uint   `json:"procedure_id"`
	ProcedureName string `json:"procedure_name"`
	ProcedureCode string `json:"procedure_code"`
	Count         int64  `json:"count"`
}

type MedicineCount struct {
	MedicineID   uint   `json:"medicine_id"`
	MedicineName string `json:"medicine_name"`
	MedicineCode string `json:"medicine_code"`
	Count        int64  `json:"count"`
}

type DiagnosisCount struct {
	Diagnosis string `json:"diagnosis"`
	Count     int64  `json:"count"`
}

// GetDashboardStats returns main dashboard statistics
// @Summary Get dashboard statistics
// @Description Get comprehensive dashboard statistics for the hospital
// @Tags Dashboard
// @Produce json
// @Param period query string false "Period filter: today, week, month, all" default(today)
// @Success 200 {object} DashboardStats
// @Router /api/dashboard/stats [get]
func GetDashboardStats(c *gin.Context) {
	db := database.DB
	stats := DashboardStats{}
	permCtx := getDashboardPermissionContext(c)

	// Get time boundaries
	now := time.Now()
	startOfDay := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
	startOfWeek := startOfDay.AddDate(0, 0, -int(now.Weekday()))
	startOfMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location())

	// Run all authorized dashboard aggregations concurrently (51 sequential queries -> ~11 parallel 1-scan queries)
	var wg sync.WaitGroup

	if permCtx.canSeePatients() {
		wg.Add(1)
		go func() {
			defer wg.Done()
			var r struct {
				Total  int64 `gorm:"column:total"`
				Today  int64 `gorm:"column:today"`
				Week   int64 `gorm:"column:week"`
				Month  int64 `gorm:"column:month"`
				Active int64 `gorm:"column:active"`
			}
			db.Raw(`
				SELECT
					COUNT(*) AS total,
					COUNT(*) FILTER (WHERE created_at >= ?) AS today,
					COUNT(*) FILTER (WHERE created_at >= ?) AS week,
					COUNT(*) FILTER (WHERE created_at >= ?) AS month,
					COUNT(*) FILTER (WHERE status = ?) AS active
				FROM patients
				WHERE deleted_at IS NULL
			`, startOfDay, startOfWeek, startOfMonth, models.PatientStatusActive).Scan(&r)
			stats.TotalPatients = r.Total
			stats.NewPatientsToday = r.Today
			stats.NewPatientsWeek = r.Week
			stats.NewPatientsMonth = r.Month
			stats.ActivePatients = r.Active
		}()
	}

	if permCtx.canSeeFrontOffice() {
		wg.Add(2)
		go func() {
			defer wg.Done()
			var r struct {
				Total      int64 `gorm:"column:total"`
				Today      int64 `gorm:"column:today"`
				Week       int64 `gorm:"column:week"`
				Month      int64 `gorm:"column:month"`
				Outpatient int64 `gorm:"column:outpatient"`
				Inpatient  int64 `gorm:"column:inpatient"`
				Emergency  int64 `gorm:"column:emergency"`
			}
			db.Raw(`
				SELECT
					COUNT(*) AS total,
					COUNT(*) FILTER (WHERE registration_date >= ?) AS today,
					COUNT(*) FILTER (WHERE registration_date >= ?) AS week,
					COUNT(*) FILTER (WHERE registration_date >= ?) AS month,
					COUNT(*) FILTER (WHERE registration_date >= ? AND registration_type = 'outpatient') AS outpatient,
					COUNT(*) FILTER (WHERE registration_date >= ? AND registration_type = 'inpatient') AS inpatient,
					COUNT(*) FILTER (WHERE registration_date >= ? AND registration_type = 'emergency') AS emergency
				FROM registrations
				WHERE deleted_at IS NULL
			`, startOfDay, startOfWeek, startOfMonth, startOfDay, startOfDay, startOfDay).Scan(&r)
			stats.TotalRegistrations = r.Total
			stats.RegistrationsToday = r.Today
			stats.RegistrationsWeek = r.Week
			stats.RegistrationsMonth = r.Month
			stats.OutpatientToday = r.Outpatient
			stats.InpatientToday = r.Inpatient
			stats.EmergencyToday = r.Emergency
		}()

		go func() {
			defer wg.Done()
			var r struct {
				Total      int64 `gorm:"column:total"`
				Today      int64 `gorm:"column:today"`
				Week       int64 `gorm:"column:week"`
				Month      int64 `gorm:"column:month"`
				InProgress int64 `gorm:"column:in_progress"`
				Waiting    int64 `gorm:"column:waiting"`
				Completed  int64 `gorm:"column:completed"`
			}
			db.Raw(`
				SELECT
					COUNT(*) AS total,
					COUNT(*) FILTER (WHERE created_at >= ?) AS today,
					COUNT(*) FILTER (WHERE created_at >= ?) AS week,
					COUNT(*) FILTER (WHERE created_at >= ?) AS month,
					COUNT(*) FILTER (WHERE status = ?) AS in_progress,
					COUNT(*) FILTER (WHERE status = ?) AS waiting,
					COUNT(*) FILTER (WHERE status = ? AND end_time >= ?) AS completed
				FROM visits
				WHERE deleted_at IS NULL
			`, startOfDay, startOfWeek, startOfMonth, models.VisitStatusInProgress, models.VisitStatusWaiting, models.VisitStatusCompleted, startOfDay).Scan(&r)
			stats.TotalVisits = r.Total
			stats.VisitsToday = r.Today
			stats.VisitsWeek = r.Week
			stats.VisitsMonth = r.Month
			stats.VisitsInProgress = r.InProgress
			stats.VisitsWaiting = r.Waiting
			stats.VisitsCompleted = r.Completed
		}()
	}

	if permCtx.canSeeBilling() {
		wg.Add(1)
		go func() {
			defer wg.Done()
			var r struct {
				TotalRevenue        float64 `gorm:"column:total_revenue"`
				RevenueToday        float64 `gorm:"column:revenue_today"`
				RevenueWeek         float64 `gorm:"column:revenue_week"`
				RevenueMonth        float64 `gorm:"column:revenue_month"`
				PendingBillings     int64   `gorm:"column:pending_billings"`
				PaidBillings        int64   `gorm:"column:paid_billings"`
				TotalBillingAmount  float64 `gorm:"column:total_billing_amount"`
				UnpaidBillingAmount float64 `gorm:"column:unpaid_billing_amount"`
			}
			db.Raw(`
				SELECT
					COALESCE(SUM(paid_amount) FILTER (WHERE status = ?), 0) AS total_revenue,
					COALESCE(SUM(paid_amount) FILTER (WHERE status = ? AND paid_at >= ?), 0) AS revenue_today,
					COALESCE(SUM(paid_amount) FILTER (WHERE status = ? AND paid_at >= ?), 0) AS revenue_week,
					COALESCE(SUM(paid_amount) FILTER (WHERE status = ? AND paid_at >= ?), 0) AS revenue_month,
					COUNT(*) FILTER (WHERE status IN (?, ?)) AS pending_billings,
					COUNT(*) FILTER (WHERE status = ? AND paid_at >= ?) AS paid_billings,
					COALESCE(SUM(final_amount) FILTER (WHERE status <> ?), 0) AS total_billing_amount,
					COALESCE(SUM(remaining_amount) FILTER (WHERE status IN (?, ?)), 0) AS unpaid_billing_amount
				FROM billings
				WHERE deleted_at IS NULL
			`,
				models.BillingStatusPaid,
				models.BillingStatusPaid, startOfDay,
				models.BillingStatusPaid, startOfWeek,
				models.BillingStatusPaid, startOfMonth,
				models.BillingStatusPending, models.BillingStatusPartial,
				models.BillingStatusPaid, startOfDay,
				models.BillingStatusCancelled,
				models.BillingStatusPending, models.BillingStatusPartial,
			).Scan(&r)
			stats.TotalRevenue = r.TotalRevenue
			stats.RevenueToday = r.RevenueToday
			stats.RevenueWeek = r.RevenueWeek
			stats.RevenueMonth = r.RevenueMonth
			stats.PendingBillings = r.PendingBillings
			stats.PaidBillings = r.PaidBillings
			stats.TotalBillingAmount = r.TotalBillingAmount
			stats.UnpaidBillingAmount = r.UnpaidBillingAmount
		}()
	}

	if permCtx.canSeeRooms() {
		wg.Add(2)
		go func() {
			defer wg.Done()
			var r struct {
				TotalBeds     int64 `gorm:"column:total_beds"`
				OccupiedBeds  int64 `gorm:"column:occupied_beds"`
				AvailableBeds int64 `gorm:"column:available_beds"`
			}
			db.Raw(`
				SELECT
					COUNT(*) AS total_beds,
					COUNT(*) FILTER (WHERE status = 'occupied') AS occupied_beds,
					COUNT(*) FILTER (WHERE status = 'available') AS available_beds
				FROM beds
				WHERE deleted_at IS NULL
			`).Scan(&r)
			stats.TotalBeds = r.TotalBeds
			stats.OccupiedBeds = r.OccupiedBeds
			stats.AvailableBeds = r.AvailableBeds
			if stats.TotalBeds > 0 {
				stats.BedOccupancyRate = float64(stats.OccupiedBeds) / float64(stats.TotalBeds) * 100
			}
			db.Model(&models.Visit{}).
				Where("visit_type = ? AND status = ?", models.VisitTypeInpatient, models.VisitStatusInProgress).
				Count(&stats.CurrentInpatients)
		}()

		go func() {
			defer wg.Done()
			var r struct {
				Total      int64 `gorm:"column:total"`
				Active     int64 `gorm:"column:active"`
				Poliklinik int64 `gorm:"column:poliklinik"`
				Inpatient  int64 `gorm:"column:inpatient"`
			}
			db.Raw(`
				SELECT
					COUNT(*) AS total,
					COUNT(*) FILTER (WHERE is_active = true) AS active,
					COUNT(*) FILTER (WHERE room_type = 'poliklinik') AS poliklinik,
					COUNT(*) FILTER (WHERE room_type = 'rawat_inap') AS inpatient
				FROM rooms
				WHERE deleted_at IS NULL
			`).Scan(&r)
			stats.TotalRooms = r.Total
			stats.ActiveRooms = r.Active
			stats.PoliklinikRooms = r.Poliklinik
			stats.InpatientRooms = r.Inpatient
		}()
	}

	if permCtx.canSeePharmacy() {
		wg.Add(1)
		go func() {
			defer wg.Done()
			var mo struct {
				Total     int64 `gorm:"column:total"`
				Today     int64 `gorm:"column:today"`
				Pending   int64 `gorm:"column:pending"`
				Completed int64 `gorm:"column:completed"`
			}
			db.Raw(`
				SELECT
					COUNT(*) AS total,
					COUNT(*) FILTER (WHERE created_at >= ?) AS today,
					COUNT(*) FILTER (WHERE status IN (?, ?, ?)) AS pending,
					COUNT(*) FILTER (WHERE status = ? AND delivered_at >= ?) AS completed
				FROM medicine_orders
				WHERE deleted_at IS NULL
			`, startOfDay, models.OrderStatusPending, models.OrderStatusReviewed, models.OrderStatusPreparing, models.OrderStatusDelivered, startOfDay).Scan(&mo)
			stats.TotalMedicineOrders = mo.Total
			stats.MedicineOrdersToday = mo.Today
			stats.PendingMedicineOrders = mo.Pending
			stats.CompletedMedicineOrders = mo.Completed

			var med struct {
				Total    int64 `gorm:"column:total"`
				LowStock int64 `gorm:"column:low_stock"`
			}
			db.Raw(`
				SELECT
					COUNT(*) FILTER (WHERE is_active = true) AS total,
					COUNT(*) FILTER (WHERE is_active = true AND min_stock > 0) AS low_stock
				FROM medicines
				WHERE deleted_at IS NULL
			`).Scan(&med)
			stats.TotalMedicines = med.Total
			stats.LowStockMedicines = med.LowStock
		}()
	}

	if permCtx.canSeeProcedures() {
		wg.Add(1)
		go func() {
			defer wg.Done()
			var r struct {
				Total     int64 `gorm:"column:total"`
				Today     int64 `gorm:"column:today"`
				Pending   int64 `gorm:"column:pending"`
				LabToday  int64 `gorm:"column:lab_today"`
				RadToday  int64 `gorm:"column:rad_today"`
			}
			db.Raw(`
				SELECT
					COUNT(*) AS total,
					COUNT(*) FILTER (WHERE created_at >= ?) AS today,
					COUNT(*) FILTER (WHERE status = ?) AS pending,
					COUNT(*) FILTER (WHERE order_type = ? AND created_at >= ?) AS lab_today,
					COUNT(*) FILTER (WHERE order_type = ? AND created_at >= ?) AS rad_today
				FROM procedure_orders
				WHERE deleted_at IS NULL
			`, startOfDay, models.ProcedureOrderStatusPending, models.ProcedureOrderTypeLaboratory, startOfDay, models.ProcedureOrderTypeRadiology, startOfDay).Scan(&r)
			stats.TotalProcedureOrders = r.Total
			stats.ProcedureOrdersToday = r.Today
			stats.PendingProcedureOrders = r.Pending
			stats.LabOrdersToday = r.LabToday
			stats.RadiologyOrdersToday = r.RadToday
		}()
	}

	if permCtx.canSeeEmployees() {
		wg.Add(1)
		go func() {
			defer wg.Done()
			var r struct {
				Total   int64 `gorm:"column:total"`
				Doctors int64 `gorm:"column:doctors"`
				Nurses  int64 `gorm:"column:nurses"`
				Active  int64 `gorm:"column:active"`
			}
			db.Raw(`
				SELECT
					COUNT(*) AS total,
					COUNT(*) FILTER (WHERE tipe_karyawan = ?) AS doctors,
					COUNT(*) FILTER (WHERE tipe_karyawan = ?) AS nurses,
					COUNT(*) FILTER (WHERE tanggal_keluar IS NULL) AS active
				FROM employees
				WHERE deleted_at IS NULL
			`, models.EmployeeTypeDokter, models.EmployeeTypePerawat).Scan(&r)
			stats.TotalEmployees = r.Total
			stats.TotalDoctors = r.Doctors
			stats.TotalNurses = r.Nurses
			stats.ActiveEmployees = r.Active
		}()
	}

	if permCtx.canSeeInventory() {
		wg.Add(1)
		go func() {
			defer wg.Done()
			var r struct {
				Total    int64 `gorm:"column:total"`
				LowStock int64 `gorm:"column:low_stock"`
			}
			db.Raw(`
				SELECT
					COUNT(*) FILTER (WHERE is_active = true) AS total,
					COUNT(*) FILTER (WHERE is_active = true AND min_stock > 0) AS low_stock
				FROM inventories
				WHERE deleted_at IS NULL
			`).Scan(&r)
			stats.TotalInventoryItems = r.Total
			stats.LowStockItems = r.LowStock
		}()
	}

	wg.Wait()

	if !permCtx.canSeePatients() {
		stats.TotalPatients = 0
		stats.NewPatientsToday = 0
		stats.NewPatientsWeek = 0
		stats.NewPatientsMonth = 0
		stats.ActivePatients = 0
	}

	if !permCtx.canSeeFrontOffice() {
		stats.TotalRegistrations = 0
		stats.RegistrationsToday = 0
		stats.RegistrationsWeek = 0
		stats.RegistrationsMonth = 0
		stats.OutpatientToday = 0
		stats.InpatientToday = 0
		stats.EmergencyToday = 0
		stats.TotalVisits = 0
		stats.VisitsToday = 0
		stats.VisitsWeek = 0
		stats.VisitsMonth = 0
		stats.VisitsInProgress = 0
		stats.VisitsWaiting = 0
		stats.VisitsCompleted = 0
	}

	if !permCtx.canSeeBilling() {
		stats.TotalRevenue = 0
		stats.RevenueToday = 0
		stats.RevenueWeek = 0
		stats.RevenueMonth = 0
		stats.PendingBillings = 0
		stats.PaidBillings = 0
		stats.TotalBillingAmount = 0
		stats.UnpaidBillingAmount = 0
	}

	if !permCtx.canSeeRooms() {
		stats.TotalBeds = 0
		stats.OccupiedBeds = 0
		stats.AvailableBeds = 0
		stats.BedOccupancyRate = 0
		stats.CurrentInpatients = 0
		stats.TotalRooms = 0
		stats.ActiveRooms = 0
		stats.PoliklinikRooms = 0
		stats.InpatientRooms = 0
	}

	if !permCtx.canSeePharmacy() {
		stats.TotalMedicineOrders = 0
		stats.MedicineOrdersToday = 0
		stats.PendingMedicineOrders = 0
		stats.CompletedMedicineOrders = 0
		stats.TotalMedicines = 0
		stats.LowStockMedicines = 0
	}

	if !permCtx.canSeeProcedures() {
		stats.TotalProcedureOrders = 0
		stats.ProcedureOrdersToday = 0
		stats.PendingProcedureOrders = 0
		stats.LabOrdersToday = 0
		stats.RadiologyOrdersToday = 0
	}

	if !permCtx.canSeeEmployees() {
		stats.TotalEmployees = 0
		stats.TotalDoctors = 0
		stats.TotalNurses = 0
		stats.ActiveEmployees = 0
	}

	if !permCtx.canSeeInventory() {
		stats.TotalInventoryItems = 0
		stats.LowStockItems = 0
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    stats,
	})
}

// GetDashboardCharts returns chart data for the dashboard
// @Summary Get dashboard chart data
// @Description Get trend data and top items for dashboard charts
// @Tags Dashboard
// @Produce json
// @Param period query string false "Period filter: week, month" default(week)
// @Success 200 {object} DashboardCharts
// @Router /api/dashboard/charts [get]
func GetDashboardCharts(c *gin.Context) {
	db := database.DB
	period := c.DefaultQuery("period", "week")
	permCtx := getDashboardPermissionContext(c)

	var startDate time.Time
	now := time.Now()

	switch period {
	case "month":
		startDate = now.AddDate(0, -1, 0)
	case "year":
		startDate = now.AddDate(-1, 0, 0)
	default: // week
		startDate = now.AddDate(0, 0, -7)
	}

	charts := DashboardCharts{
		RegistrationTrends:  []DashboardTrend{},
		RevenueTrends:       []DashboardTrend{},
		VisitTypeTrends:     []DashboardTrend{},
		PaymentMethodTrends: []DashboardTrend{},
		TopRooms:            []RoomVisitCount{},
		TopDoctors:          []DoctorVisitCount{},
		TopProcedures:       []ProcedureCount{},
		TopMedicines:        []MedicineCount{},
		TopDiagnoses:        []DiagnosisCount{},
	}

	// ==================== REGISTRATION TRENDS ====================
	var regTrends []struct {
		Date  string
		Count int64
	}

	db.Model(&models.Registration{}).
		Select("DATE(registration_date) as date, COUNT(*) as count").
		Where("registration_date >= ?", startDate).
		Group("DATE(registration_date)").
		Order("date").
		Scan(&regTrends)

	for _, trend := range regTrends {
		charts.RegistrationTrends = append(charts.RegistrationTrends, DashboardTrend{
			Label: trend.Date,
			Count: trend.Count,
		})
	}

	// ==================== REVENUE TRENDS ====================
	var revTrends []struct {
		Date  string
		Value float64
	}

	db.Model(&models.Billing{}).
		Select("DATE(paid_at) as date, COALESCE(SUM(paid_amount), 0) as value").
		Where("status = ? AND paid_at >= ?", models.BillingStatusPaid, startDate).
		Group("DATE(paid_at)").
		Order("date").
		Scan(&revTrends)

	for _, trend := range revTrends {
		charts.RevenueTrends = append(charts.RevenueTrends, DashboardTrend{
			Label: trend.Date,
			Value: trend.Value,
		})
	}

	// ==================== VISIT TYPE TRENDS ====================
	var visitTypeTrends []struct {
		VisitType string
		Count     int64
	}

	db.Model(&models.Visit{}).
		Select("visit_type, COUNT(*) as count").
		Where("created_at >= ?", startDate).
		Group("visit_type").
		Order("count DESC").
		Scan(&visitTypeTrends)

	for _, trend := range visitTypeTrends {
		charts.VisitTypeTrends = append(charts.VisitTypeTrends, DashboardTrend{
			Label: trend.VisitType,
			Count: trend.Count,
		})
	}

	// ==================== PAYMENT METHOD TRENDS ====================
	var paymentTrends []struct {
		PaymentMethod string
		Count         int64
		Value         float64
	}

	db.Model(&models.Registration{}).
		Select("payment_method, COUNT(*) as count").
		Where("registration_date >= ?", startDate).
		Group("payment_method").
		Order("count DESC").
		Scan(&paymentTrends)

	for _, trend := range paymentTrends {
		charts.PaymentMethodTrends = append(charts.PaymentMethodTrends, DashboardTrend{
			Label: trend.PaymentMethod,
			Count: trend.Count,
			Value: trend.Value,
		})
	}

	// ==================== TOP ROOMS BY VISITS ====================
	var topRooms []struct {
		RoomID   uint
		RoomName string
		RoomCode string
		Count    int64
	}

	db.Model(&models.Visit{}).
		Select("visits.room_id, rooms.name as room_name, rooms.code as room_code, COUNT(*) as count").
		Joins("LEFT JOIN rooms ON rooms.id = visits.room_id").
		Where("visits.created_at >= ?", startDate).
		Group("visits.room_id, rooms.name, rooms.code").
		Order("count DESC").
		Limit(10).
		Scan(&topRooms)

	for _, room := range topRooms {
		charts.TopRooms = append(charts.TopRooms, RoomVisitCount{
			RoomID:   room.RoomID,
			RoomName: room.RoomName,
			RoomCode: room.RoomCode,
			Count:    room.Count,
		})
	}

	// ==================== TOP DOCTORS BY VISITS ====================
	var topDoctors []struct {
		DoctorID   uint
		DoctorName string
		Count      int64
	}

	db.Model(&models.Visit{}).
		Select("visits.doctor_id, employees.nama_lengkap as doctor_name, COUNT(*) as count").
		Joins("LEFT JOIN employees ON employees.id = visits.doctor_id").
		Where("visits.created_at >= ? AND visits.doctor_id IS NOT NULL", startDate).
		Group("visits.doctor_id, employees.nama_lengkap").
		Order("count DESC").
		Limit(10).
		Scan(&topDoctors)

	for _, doc := range topDoctors {
		charts.TopDoctors = append(charts.TopDoctors, DoctorVisitCount{
			DoctorID:   doc.DoctorID,
			DoctorName: doc.DoctorName,
			Count:      doc.Count,
		})
	}

	// ==================== TOP PROCEDURES ====================
	var topProcs []struct {
		ProcedureID   uint
		ProcedureName string
		ProcedureCode string
		Count         int64
	}

	db.Model(&models.ProcedureOrderItem{}).
		Select("procedure_order_items.procedure_id, procedures.name as procedure_name, procedures.code as procedure_code, COUNT(*) as count").
		Joins("LEFT JOIN procedures ON procedures.id = procedure_order_items.procedure_id").
		Joins("LEFT JOIN procedure_orders ON procedure_orders.id = procedure_order_items.procedure_order_id").
		Where("procedure_orders.created_at >= ?", startDate).
		Group("procedure_order_items.procedure_id, procedures.name, procedures.code").
		Order("count DESC").
		Limit(10).
		Scan(&topProcs)

	for _, proc := range topProcs {
		charts.TopProcedures = append(charts.TopProcedures, ProcedureCount{
			ProcedureID:   proc.ProcedureID,
			ProcedureName: proc.ProcedureName,
			ProcedureCode: proc.ProcedureCode,
			Count:         proc.Count,
		})
	}

	// ==================== TOP MEDICINES ====================
	var topMeds []struct {
		MedicineID   uint
		MedicineName string
		MedicineCode string
		Count        int64
	}

	db.Model(&models.MedicineOrderItem{}).
		Select("medicine_order_items.medicine_id, medicines.name as medicine_name, medicines.code as medicine_code, SUM(medicine_order_items.quantity) as count").
		Joins("LEFT JOIN medicines ON medicines.id = medicine_order_items.medicine_id").
		Joins("LEFT JOIN medicine_orders ON medicine_orders.id = medicine_order_items.medicine_order_id").
		Where("medicine_orders.created_at >= ?", startDate).
		Group("medicine_order_items.medicine_id, medicines.name, medicines.code").
		Order("count DESC").
		Limit(10).
		Scan(&topMeds)

	for _, med := range topMeds {
		charts.TopMedicines = append(charts.TopMedicines, MedicineCount{
			MedicineID:   med.MedicineID,
			MedicineName: med.MedicineName,
			MedicineCode: med.MedicineCode,
			Count:        med.Count,
		})
	}

	// ==================== TOP DIAGNOSES ====================
	var topDiag []struct {
		Diagnosis string
		Count     int64
	}

	db.Model(&models.Visit{}).
		Select("diagnosis, COUNT(*) as count").
		Where("created_at >= ? AND diagnosis IS NOT NULL AND diagnosis != ''", startDate).
		Group("diagnosis").
		Order("count DESC").
		Limit(10).
		Scan(&topDiag)

	for _, diag := range topDiag {
		charts.TopDiagnoses = append(charts.TopDiagnoses, DiagnosisCount{
			Diagnosis: diag.Diagnosis,
			Count:     diag.Count,
		})
	}

	if !permCtx.canSeeFrontOffice() {
		charts.RegistrationTrends = []DashboardTrend{}
		charts.VisitTypeTrends = []DashboardTrend{}
		charts.TopRooms = []RoomVisitCount{}
		charts.TopDoctors = []DoctorVisitCount{}
		charts.TopDiagnoses = []DiagnosisCount{}
	}

	if !permCtx.canSeeBilling() && !permCtx.canSeeFrontOffice() {
		charts.PaymentMethodTrends = []DashboardTrend{}
	}

	if !permCtx.canSeeBilling() {
		charts.RevenueTrends = []DashboardTrend{}
	}

	if !permCtx.canSeeProcedures() {
		charts.TopProcedures = []ProcedureCount{}
	}

	if !permCtx.canSeePharmacy() {
		charts.TopMedicines = []MedicineCount{}
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    charts,
	})
}

// GetDashboardSummary returns a quick summary for dashboard widgets
// @Summary Get dashboard summary
// @Description Get quick summary with daily/weekly/monthly comparisons
// @Tags Dashboard
// @Produce json
// @Success 200 {object} map[string]interface{}
// @Router /api/dashboard/summary [get]
func GetDashboardSummary(c *gin.Context) {
	db := database.DB
	permCtx := getDashboardPermissionContext(c)
	now := time.Now()
	startOfDay := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
	startOfWeek := startOfDay.AddDate(0, 0, -int(now.Weekday()))
	startOfMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location())

	// Yesterday for comparison
	yesterday := startOfDay.AddDate(0, 0, -1)
	lastWeek := startOfWeek.AddDate(0, 0, -7)
	lastMonth := startOfMonth.AddDate(0, -1, 0)

	summary := make(map[string]interface{})

	// Today's Summary
	var todaySummary struct {
		Registrations int64
		Visits        int64
		Revenue       float64
		NewPatients   int64
	}

	db.Model(&models.Registration{}).Where("registration_date >= ?", startOfDay).Count(&todaySummary.Registrations)
	db.Model(&models.Visit{}).Where("created_at >= ?", startOfDay).Count(&todaySummary.Visits)
	db.Model(&models.Billing{}).
		Where("status = ? AND paid_at >= ?", models.BillingStatusPaid, startOfDay).
		Select("COALESCE(SUM(paid_amount), 0)").
		Scan(&todaySummary.Revenue)
	db.Model(&models.Patient{}).Where("created_at >= ?", startOfDay).Count(&todaySummary.NewPatients)

	// Yesterday's Summary (for comparison)
	var yesterdaySummary struct {
		Registrations int64
		Visits        int64
		Revenue       float64
	}

	db.Model(&models.Registration{}).
		Where("registration_date >= ? AND registration_date < ?", yesterday, startOfDay).
		Count(&yesterdaySummary.Registrations)
	db.Model(&models.Visit{}).
		Where("created_at >= ? AND created_at < ?", yesterday, startOfDay).
		Count(&yesterdaySummary.Visits)
	db.Model(&models.Billing{}).
		Where("status = ? AND paid_at >= ? AND paid_at < ?", models.BillingStatusPaid, yesterday, startOfDay).
		Select("COALESCE(SUM(paid_amount), 0)").
		Scan(&yesterdaySummary.Revenue)

	summary["today"] = gin.H{
		"registrations":        todaySummary.Registrations,
		"visits":               todaySummary.Visits,
		"revenue":              todaySummary.Revenue,
		"new_patients":         todaySummary.NewPatients,
		"registrations_change": calculatePercentageChange(float64(yesterdaySummary.Registrations), float64(todaySummary.Registrations)),
		"visits_change":        calculatePercentageChange(float64(yesterdaySummary.Visits), float64(todaySummary.Visits)),
		"revenue_change":       calculatePercentageChange(yesterdaySummary.Revenue, todaySummary.Revenue),
	}

	// This Week's Summary
	var weekSummary struct {
		Registrations int64
		Visits        int64
		Revenue       float64
	}

	db.Model(&models.Registration{}).Where("registration_date >= ?", startOfWeek).Count(&weekSummary.Registrations)
	db.Model(&models.Visit{}).Where("created_at >= ?", startOfWeek).Count(&weekSummary.Visits)
	db.Model(&models.Billing{}).
		Where("status = ? AND paid_at >= ?", models.BillingStatusPaid, startOfWeek).
		Select("COALESCE(SUM(paid_amount), 0)").
		Scan(&weekSummary.Revenue)

	// Last Week (for comparison)
	var lastWeekSummary struct {
		Registrations int64
		Revenue       float64
	}

	db.Model(&models.Registration{}).
		Where("registration_date >= ? AND registration_date < ?", lastWeek, startOfWeek).
		Count(&lastWeekSummary.Registrations)
	db.Model(&models.Billing{}).
		Where("status = ? AND paid_at >= ? AND paid_at < ?", models.BillingStatusPaid, lastWeek, startOfWeek).
		Select("COALESCE(SUM(paid_amount), 0)").
		Scan(&lastWeekSummary.Revenue)

	summary["week"] = gin.H{
		"registrations":        weekSummary.Registrations,
		"visits":               weekSummary.Visits,
		"revenue":              weekSummary.Revenue,
		"registrations_change": calculatePercentageChange(float64(lastWeekSummary.Registrations), float64(weekSummary.Registrations)),
		"revenue_change":       calculatePercentageChange(lastWeekSummary.Revenue, weekSummary.Revenue),
	}

	// This Month's Summary
	var monthSummary struct {
		Registrations int64
		Visits        int64
		Revenue       float64
	}

	db.Model(&models.Registration{}).Where("registration_date >= ?", startOfMonth).Count(&monthSummary.Registrations)
	db.Model(&models.Visit{}).Where("created_at >= ?", startOfMonth).Count(&monthSummary.Visits)
	db.Model(&models.Billing{}).
		Where("status = ? AND paid_at >= ?", models.BillingStatusPaid, startOfMonth).
		Select("COALESCE(SUM(paid_amount), 0)").
		Scan(&monthSummary.Revenue)

	// Last Month (for comparison)
	var lastMonthSummary struct {
		Registrations int64
		Revenue       float64
	}

	db.Model(&models.Registration{}).
		Where("registration_date >= ? AND registration_date < ?", lastMonth, startOfMonth).
		Count(&lastMonthSummary.Registrations)
	db.Model(&models.Billing{}).
		Where("status = ? AND paid_at >= ? AND paid_at < ?", models.BillingStatusPaid, lastMonth, startOfMonth).
		Select("COALESCE(SUM(paid_amount), 0)").
		Scan(&lastMonthSummary.Revenue)

	summary["month"] = gin.H{
		"registrations":        monthSummary.Registrations,
		"visits":               monthSummary.Visits,
		"revenue":              monthSummary.Revenue,
		"registrations_change": calculatePercentageChange(float64(lastMonthSummary.Registrations), float64(monthSummary.Registrations)),
		"revenue_change":       calculatePercentageChange(lastMonthSummary.Revenue, monthSummary.Revenue),
	}

	// Queue Status (current)
	var queueStatus struct {
		Waiting    int64
		InProgress int64
		Completed  int64
	}

	db.Model(&models.Visit{}).
		Where("status = ? AND DATE(created_at) = DATE(?)", models.VisitStatusWaiting, now).
		Count(&queueStatus.Waiting)
	db.Model(&models.Visit{}).
		Where("status = ? AND DATE(created_at) = DATE(?)", models.VisitStatusInProgress, now).
		Count(&queueStatus.InProgress)
	db.Model(&models.Visit{}).
		Where("status = ? AND DATE(end_time) = DATE(?)", models.VisitStatusCompleted, now).
		Count(&queueStatus.Completed)

	summary["queue_status"] = gin.H{
		"waiting":     queueStatus.Waiting,
		"in_progress": queueStatus.InProgress,
		"completed":   queueStatus.Completed,
	}

	if !permCtx.canSeeFrontOffice() {
		summary["today"] = gin.H{
			"registrations":        0,
			"visits":               0,
			"revenue":              0,
			"new_patients":         0,
			"registrations_change": 0,
			"visits_change":        0,
			"revenue_change":       0,
		}
		summary["week"] = gin.H{
			"registrations":        0,
			"visits":               0,
			"revenue":              0,
			"registrations_change": 0,
			"revenue_change":       0,
		}
		summary["month"] = gin.H{
			"registrations":        0,
			"visits":               0,
			"revenue":              0,
			"registrations_change": 0,
			"revenue_change":       0,
		}
		summary["queue_status"] = gin.H{
			"waiting":     0,
			"in_progress": 0,
			"completed":   0,
		}
	} else if !permCtx.canSeeBilling() {
		summary["today"] = gin.H{
			"registrations":        todaySummary.Registrations,
			"visits":               todaySummary.Visits,
			"revenue":              0,
			"new_patients":         todaySummary.NewPatients,
			"registrations_change": calculatePercentageChange(float64(yesterdaySummary.Registrations), float64(todaySummary.Registrations)),
			"visits_change":        calculatePercentageChange(float64(yesterdaySummary.Visits), float64(todaySummary.Visits)),
			"revenue_change":       0,
		}
		summary["week"] = gin.H{
			"registrations":        weekSummary.Registrations,
			"visits":               weekSummary.Visits,
			"revenue":              0,
			"registrations_change": calculatePercentageChange(float64(lastWeekSummary.Registrations), float64(weekSummary.Registrations)),
			"revenue_change":       0,
		}
		summary["month"] = gin.H{
			"registrations":        monthSummary.Registrations,
			"visits":               monthSummary.Visits,
			"revenue":              0,
			"registrations_change": calculatePercentageChange(float64(lastMonthSummary.Registrations), float64(monthSummary.Registrations)),
			"revenue_change":       0,
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data":    summary,
	})
}

// calculatePercentageChange calculates the percentage change between two values
func calculatePercentageChange(oldValue, newValue float64) float64 {
	if oldValue == 0 {
		if newValue > 0 {
			return 100
		}
		return 0
	}
	return ((newValue - oldValue) / oldValue) * 100
}

// GetRecentActivity returns recent activities for the dashboard
// @Summary Get recent activities
// @Description Get recent registrations, visits, and billing activities
// @Tags Dashboard
// @Produce json
// @Param limit query int false "Number of items to return" default(10)
// @Success 200 {object} map[string]interface{}
// @Router /api/dashboard/recent [get]
func GetRecentActivity(c *gin.Context) {
	db := database.DB
	limit := 10
	permCtx := getDashboardPermissionContext(c)

	// Recent Registrations
	var recentRegistrations []models.Registration
	db.Preload("Patient").
		Preload("DestinationRoom").
		Preload("Doctor").
		Order("created_at DESC").
		Limit(limit).
		Find(&recentRegistrations)

	// Recent Visits
	var recentVisits []models.Visit
	db.Preload("Room").
		Preload("Doctor").
		Preload("Registration.Patient").
		Order("created_at DESC").
		Limit(limit).
		Find(&recentVisits)

	// Recent Payments
	var recentPayments []models.Billing
	db.Preload("Visit.Registration.Patient").
		Where("status = ?", models.BillingStatusPaid).
		Order("paid_at DESC").
		Limit(limit).
		Find(&recentPayments)

	if !permCtx.canSeeFrontOffice() {
		recentRegistrations = []models.Registration{}
		recentVisits = []models.Visit{}
	}

	if !permCtx.canSeeBilling() {
		recentPayments = []models.Billing{}
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data": gin.H{
			"recent_registrations": recentRegistrations,
			"recent_visits":        recentVisits,
			"recent_payments":      recentPayments,
		},
	})
}

// GetBedMonitoring returns bed monitoring data
// @Summary Get bed monitoring
// @Description Get bed occupancy status per room
// @Tags Dashboard
// @Produce json
// @Success 200 {object} map[string]interface{}
// @Router /api/dashboard/bed-monitoring [get]
func GetBedMonitoring(c *gin.Context) {
	db := database.DB
	permCtx := getDashboardPermissionContext(c)

	type RoomBedStatus struct {
		RoomID        uint    `json:"room_id"`
		RoomName      string  `json:"room_name"`
		RoomCode      string  `json:"room_code"`
		RoomClass     string  `json:"room_class"`
		TotalBeds     int64   `json:"total_beds"`
		OccupiedBeds  int64   `json:"occupied_beds"`
		AvailableBeds int64   `json:"available_beds"`
		OccupancyRate float64 `json:"occupancy_rate"`
	}

	var roomStats []RoomBedStatus

	// Get all inpatient rooms with bed counts
	db.Raw(`
		SELECT 
			r.id as room_id,
			r.name as room_name,
			r.code as room_code,
			r.room_class,
			COUNT(b.id) as total_beds,
			SUM(CASE WHEN b.status = 'occupied' THEN 1 ELSE 0 END) as occupied_beds,
			SUM(CASE WHEN b.status = 'available' THEN 1 ELSE 0 END) as available_beds
		FROM rooms r
		LEFT JOIN room_units ru ON ru.room_id = r.id
		LEFT JOIN beds b ON b.room_unit_id = ru.id
		WHERE r.has_bed = true AND r.is_active = true AND r.deleted_at IS NULL
		GROUP BY r.id, r.name, r.code, r.room_class
		ORDER BY r.name
	`).Scan(&roomStats)

	// Calculate occupancy rate
	for i := range roomStats {
		if roomStats[i].TotalBeds > 0 {
			roomStats[i].OccupancyRate = float64(roomStats[i].OccupiedBeds) / float64(roomStats[i].TotalBeds) * 100
		}
	}

	// Summary
	var totalBeds, occupiedBeds, availableBeds int64
	for _, rs := range roomStats {
		totalBeds += rs.TotalBeds
		occupiedBeds += rs.OccupiedBeds
		availableBeds += rs.AvailableBeds
	}

	var overallOccupancyRate float64
	if totalBeds > 0 {
		overallOccupancyRate = float64(occupiedBeds) / float64(totalBeds) * 100
	}

	if !permCtx.canSeeRooms() {
		roomStats = []RoomBedStatus{}
		totalBeds = 0
		occupiedBeds = 0
		availableBeds = 0
		overallOccupancyRate = 0
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"data": gin.H{
			"rooms": roomStats,
			"summary": gin.H{
				"total_beds":     totalBeds,
				"occupied_beds":  occupiedBeds,
				"available_beds": availableBeds,
				"occupancy_rate": overallOccupancyRate,
			},
		},
	})
}
