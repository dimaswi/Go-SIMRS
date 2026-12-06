package models

import (
	"time"

	"gorm.io/gorm"
)

// BPJSConfig stores BPJS API configuration
type BPJSConfig struct {
	ID          uint           `gorm:"primarykey" json:"id"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
	Key         string         `gorm:"uniqueIndex;not null;size:100" json:"key"`
	Value       string         `gorm:"type:text" json:"value"`
	Description string         `gorm:"type:text" json:"description"`
	IsEncrypted bool           `gorm:"default:false" json:"is_encrypted"`
	IsSecret    bool           `gorm:"default:false" json:"is_secret"` // If true, don't return value to frontend
}

// BPJSQueue stores BPJS online queue data
type BPJSQueue struct {
	ID        uint           `gorm:"primarykey" json:"id"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`

	// BPJS Data
	KodeBooking    string    `gorm:"uniqueIndex;not null;size:50" json:"kode_booking"`
	NomorAntrean   string    `gorm:"column:nomor_antrean;not null;size:20" json:"nomor_antrean"`
	AngkaAntrean   int       `gorm:"column:angka_antrean" json:"angka_antrean"`
	NoKartu        string    `gorm:"column:no_kartu;size:20;index" json:"no_kartu"` // Nomor kartu BPJS
	NIK            string    `gorm:"column:nik;size:20;index" json:"nik"`
	NamaPasien     string    `gorm:"column:nama_pasien;size:100" json:"nama_pasien"`
	NoHP           string    `gorm:"column:no_hp;size:20" json:"no_hp"`
	TanggalPeriksa time.Time `gorm:"column:tanggal_periksa;not null;index" json:"tanggal_periksa"`

	// Poli Info
	KodePoli   string `gorm:"column:kode_poli;not null;size:10;index" json:"kode_poli"`
	NamaPoli   string `gorm:"column:nama_poli;size:100" json:"nama_poli"`
	KodeDokter string `gorm:"column:kode_dokter;size:20" json:"kode_dokter"`
	NamaDokter string `gorm:"column:nama_dokter;size:100" json:"nama_dokter"`
	JamPraktek string `gorm:"column:jam_praktek;size:20" json:"jam_praktek"`

	// Reference
	JenisKunjungan   int    `gorm:"column:jenis_kunjungan;default:1" json:"jenis_kunjungan"` // 1=FKTP, 2=Internal, 3=Kontrol, 4=Antar RS
	NomorReferensi   string `gorm:"column:nomor_referensi;size:50" json:"nomor_referensi"`
	NoRM             string `gorm:"column:no_rm;size:20;index" json:"no_rm"`
	JenisPasien      string `gorm:"column:jenis_pasien;size:20;default:'JKN'" json:"jenis_pasien"` // JKN, NON-JKN
	EstimasiDilayani int64  `gorm:"column:estimasi_dilayani" json:"estimasi_dilayani"`             // Milliseconds

	// Status Tracking
	Status       string     `gorm:"default:'booking';size:20" json:"status"` // booking, checkin, dipanggil, dilayani, selesai, batal
	Keterangan   string     `gorm:"type:text" json:"keterangan"`
	WaktuCheckin *time.Time `json:"waktu_checkin"`
	WaktuBatal   *time.Time `json:"waktu_batal"`

	// Farmasi
	NomorAntreanFarmasi int    `gorm:"default:0" json:"nomor_antrean_farmasi"`
	StatusFarmasi       string `gorm:"size:20" json:"status_farmasi"` // menunggu, dipanggil, dilayani, selesai

	// Farmasi BPJS Task Buffer
	// Ketika Task 5 belum terkirim tapi farmasi sudah dimulai/selesai,
	// simpan di sini. Task 6 & 7 akan otomatis dikirim setelah Task 5 sukses.
	FarmasiReadyAt    *time.Time `json:"farmasi_ready_at"`                   // Waktu resep dibuat / mulai tunggu farmasi (buffer Task 6)
	FarmasiJenisResep string     `gorm:"size:20" json:"farmasi_jenis_resep"` // racikan / non racikan (buffer)
	FarmasiSelesaiAt  *time.Time `json:"farmasi_selesai_at"`                 // Waktu serah obat selesai (buffer Task 7)

	// Task Tracking (BPJS Task IDs - untuk kirim update ke BPJS)
	Task1At *time.Time `json:"task1_at"` // Mulai tunggu admisi
	Task2At *time.Time `json:"task2_at"` // Selesai tunggu admisi / mulai pendaftaran
	Task3At *time.Time `json:"task3_at"` // Selesai pendaftaran / mulai tunggu poli
	Task4At *time.Time `json:"task4_at"` // Dipanggil dokter
	Task5At *time.Time `json:"task5_at"` // Selesai periksa
	Task6At *time.Time `json:"task6_at"` // Mulai tunggu farmasi
	Task7At *time.Time `json:"task7_at"` // Selesai farmasi / serah obat

	// Link to SIMRS
	PatientID       *uint `gorm:"index" json:"patient_id"`
	QueueID         *uint `gorm:"index" json:"queue_id,omitempty"`
	RegistrationID  *uint `gorm:"index" json:"registration_id"`
	VisitID         *uint `gorm:"index" json:"visit_id"`
	RoomQueueID     *uint `gorm:"index" json:"room_queue_id"`
	RoomID          *uint `gorm:"index" json:"room_id"`
	PoliMappingID   *uint `gorm:"index" json:"poli_mapping_id"`
	DoctorMappingID *uint `gorm:"index" json:"doctor_mapping_id"`

	// Sync Status
	SyncStatus     string     `gorm:"default:'pending';size:20" json:"sync_status"` // pending, synced, failed
	AddAntreanSent bool       `gorm:"default:false" json:"add_antrean_sent"`        // Apakah sudah dikirim ke /antrean/add
	AddAntreanCode int        `gorm:"default:0" json:"add_antrean_code"`            // Response code dari /antrean/add (200=sukses)
	AddAntreanMsg  string     `gorm:"type:text" json:"add_antrean_msg"`             // Response message dari /antrean/add
	LastSyncAt     *time.Time `json:"last_sync_at"`
	SyncError      string     `gorm:"type:text" json:"sync_error"`
	Source         string     `gorm:"-" json:"source,omitempty"` // Computed: mjkn, kiosk, manual

	// Relations
	Patient       *Patient           `gorm:"foreignKey:PatientID" json:"patient,omitempty"`
	Queue         *Queue             `gorm:"foreignKey:QueueID" json:"queue,omitempty"`
	Registration  *Registration      `gorm:"foreignKey:RegistrationID" json:"registration,omitempty"`
	Visit         *Visit             `gorm:"foreignKey:VisitID" json:"visit,omitempty"`
	RoomQueue     *RoomQueue         `gorm:"foreignKey:RoomQueueID" json:"room_queue,omitempty"`
	Room          *Room              `gorm:"foreignKey:RoomID" json:"room,omitempty"`
	PoliMapping   *BPJSPoliMapping   `gorm:"foreignKey:PoliMappingID" json:"poli_mapping,omitempty"`
	DoctorMapping *BPJSDoctorMapping `gorm:"foreignKey:DoctorMappingID" json:"doctor_mapping,omitempty"`
}

// BPJSSyncLog stores API request/response logs
type BPJSSyncLog struct {
	ID        uint      `gorm:"primarykey" json:"id"`
	CreatedAt time.Time `json:"created_at"`

	// Request Info
	Endpoint    string `gorm:"not null;size:255;index" json:"endpoint"`
	Method      string `gorm:"not null;size:10" json:"method"`
	RequestBody string `gorm:"type:text" json:"request_body"`

	// Response Info
	ResponseCode int    `json:"response_code"`
	ResponseBody string `gorm:"type:text" json:"response_body"`

	// Status
	Status       string `gorm:"not null;size:20;index" json:"status"` // success, failed, timeout
	ErrorMessage string `gorm:"type:text" json:"error_message"`

	// Timing
	RequestAt  time.Time  `gorm:"not null;index" json:"request_at"`
	ResponseAt *time.Time `json:"response_at"`
	DurationMs int        `json:"duration_ms"`

	// Reference
	ReferenceType string `gorm:"size:50" json:"reference_type"` // bpjs_queue, sep, claim
	ReferenceID   *uint  `json:"reference_id"`
}

// BPJSPoliMapping maps SIMRS rooms to BPJS poli codes
type BPJSPoliMapping struct {
	ID        uint           `gorm:"primarykey" json:"id"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`

	// SIMRS Room
	RoomID   uint   `gorm:"not null;uniqueIndex" json:"room_id"`
	RoomCode string `gorm:"size:20" json:"room_code"`
	RoomName string `gorm:"size:100" json:"room_name"`

	// BPJS Poli
	KodePoliBPJS string `gorm:"not null;size:10;index" json:"kode_poli_bpjs"`
	NamaPoliBPJS string `gorm:"size:100" json:"nama_poli_bpjs"`

	IsActive bool `gorm:"default:true" json:"is_active"`

	// Relations
	Room           *Room               `gorm:"foreignKey:RoomID" json:"room,omitempty"`
	DoctorMappings []BPJSDoctorMapping `gorm:"foreignKey:PoliMappingID" json:"doctor_mappings,omitempty"`
}

// BPJSDoctorMapping maps SIMRS doctor schedules to BPJS doctor codes
// Each doctor can have different BPJS codes for different poli
type BPJSDoctorMapping struct {
	ID        uint           `gorm:"primarykey" json:"id"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`

	// Link to Poli Mapping
	PoliMappingID uint             `gorm:"not null;index" json:"poli_mapping_id"`
	PoliMapping   *BPJSPoliMapping `gorm:"foreignKey:PoliMappingID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE" json:"poli_mapping,omitempty"`

	// SIMRS Doctor Schedule (Optional - nullable)
	DoctorScheduleID *uint           `gorm:"index" json:"doctor_schedule_id"` // Optional - specific schedule
	DoctorSchedule   *DoctorSchedule `gorm:"foreignKey:DoctorScheduleID" json:"doctor_schedule,omitempty"`

	// SIMRS Employee (Doctor)
	EmployeeID   uint      `gorm:"not null;index" json:"employee_id"`
	Employee     *Employee `gorm:"foreignKey:EmployeeID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE" json:"employee,omitempty"`
	EmployeeName string    `gorm:"size:100" json:"employee_name"` // Cache for display

	// BPJS Doctor Info
	KodeDokterBPJS string `gorm:"not null;size:20;index" json:"kode_dokter_bpjs"`
	NamaDokterBPJS string `gorm:"size:100" json:"nama_dokter_bpjs"`

	// Schedule Info from BPJS (for display/validation)
	JadwalHari  string `gorm:"size:50" json:"jadwal_hari"` // e.g., "Senin, Rabu, Jumat"
	JamPraktek  string `gorm:"size:50" json:"jam_praktek"` // e.g., "08:00-12:00"
	KuotaJKN    int    `gorm:"default:0" json:"kuota_jkn"` // Kuota pasien JKN per hari
	KuotaNonJKN int    `gorm:"default:0" json:"kuota_non_jkn"`

	IsActive bool `gorm:"default:true" json:"is_active"`
}

// TableName returns the table name for BPJSConfig
func (BPJSConfig) TableName() string {
	return "bpjs_configs"
}

// TableName returns the table name for BPJSQueue
func (BPJSQueue) TableName() string {
	return "bpjs_queues"
}

// TableName returns the table name for BPJSSyncLog
func (BPJSSyncLog) TableName() string {
	return "bpjs_sync_logs"
}

// TableName returns the table name for BPJSPoliMapping
func (BPJSPoliMapping) TableName() string {
	return "bpjs_poli_mappings"
}

// TableName returns the table name for BPJSDoctorMapping
func (BPJSDoctorMapping) TableName() string {
	return "bpjs_doctor_mappings"
}

// BPJS Config Keys
const (
	BPJSConfigConsID          = "bpjs_cons_id"
	BPJSConfigSecretKey       = "bpjs_secret_key"
	BPJSConfigUserKey         = "bpjs_user_key"
	BPJSConfigKodePPK         = "bpjs_kode_ppk"
	BPJSConfigNamaPPK         = "bpjs_nama_ppk"
	BPJSConfigEnvironment     = "bpjs_environment"
	BPJSConfigBaseURLDev      = "bpjs_base_url_dev"
	BPJSConfigBaseURLProd     = "bpjs_base_url_prod"
	BPJSConfigSyncInterval    = "bpjs_sync_interval_minutes"
	BPJSConfigAutoSyncEnabled = "bpjs_auto_sync_enabled"
)

// Default BPJS Config values
var DefaultBPJSConfigs = []BPJSConfig{
	{Key: BPJSConfigConsID, Value: "", Description: "Consumer ID dari BPJS", IsEncrypted: false, IsSecret: false},
	{Key: BPJSConfigSecretKey, Value: "", Description: "Secret Key dari BPJS", IsEncrypted: false, IsSecret: true},
	{Key: BPJSConfigUserKey, Value: "", Description: "User Key dari BPJS", IsEncrypted: false, IsSecret: true},
	{Key: BPJSConfigKodePPK, Value: "", Description: "Kode Faskes/PPK", IsEncrypted: false, IsSecret: false},
	{Key: BPJSConfigNamaPPK, Value: "", Description: "Nama Faskes", IsEncrypted: false, IsSecret: false},
	{Key: BPJSConfigEnvironment, Value: "development", Description: "Environment: development atau production", IsEncrypted: false, IsSecret: false},
	{Key: BPJSConfigBaseURLDev, Value: "https://apijkn-dev.bpjs-kesehatan.go.id", Description: "Base URL Development", IsEncrypted: false, IsSecret: false},
	{Key: BPJSConfigBaseURLProd, Value: "https://apijkn.bpjs-kesehatan.go.id", Description: "Base URL Production", IsEncrypted: false, IsSecret: false},
	{Key: BPJSConfigSyncInterval, Value: "5", Description: "Interval sinkronisasi dalam menit", IsEncrypted: false, IsSecret: false},
	{Key: BPJSConfigAutoSyncEnabled, Value: "false", Description: "Enable auto sync", IsEncrypted: false, IsSecret: false},
}
