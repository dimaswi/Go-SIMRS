package models

import (
	"time"

	"gorm.io/gorm"
)

const (
	PharmacySaleStatusPending   = "pending"
	PharmacySaleStatusCompleted = "completed"
	PharmacySaleStatusCancelled = "cancelled"

	PharmacySalePaymentUnpaid    = "unpaid"
	PharmacySalePaymentPaid      = "paid"
	PharmacySalePaymentCancelled = "cancelled"
)

// PharmacySale merepresentasikan transaksi penjualan langsung (OTC) apotek tanpa pendaftaran pasien
type PharmacySale struct {
	ID        uint           `gorm:"primarykey" json:"id"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`

	SaleNumber string    `gorm:"size:50;uniqueIndex;not null" json:"sale_number"` // OTC-YYYYMMDD-XXXX
	SaleDate   time.Time `gorm:"not null" json:"sale_date"`

	PharmacyRoomID uint  `gorm:"not null;index" json:"pharmacy_room_id"`
	PharmacyRoom   *Room `gorm:"foreignKey:PharmacyRoomID" json:"pharmacy_room,omitempty"`

	BuyerName    string `gorm:"size:150;not null" json:"buyer_name"`
	BuyerPhone   string `gorm:"size:30" json:"buyer_phone,omitempty"`
	BuyerAddress string `gorm:"type:text" json:"buyer_address,omitempty"`

	// Opsional jika pembeli merupakan pasien terdaftar
	PatientID *uint    `gorm:"index" json:"patient_id,omitempty"`
	Patient   *Patient `gorm:"foreignKey:PatientID" json:"patient,omitempty"`

	TotalAmount   float64 `gorm:"type:decimal(15,2);default:0" json:"total_amount"`
	Status        string  `gorm:"size:20;default:'pending';index" json:"status"`         // pending, completed, cancelled
	PaymentStatus string  `gorm:"size:20;default:'unpaid';index" json:"payment_status"`  // unpaid, paid, cancelled

	BillingID *uint    `gorm:"index" json:"billing_id,omitempty"`
	Billing   *Billing `gorm:"foreignKey:BillingID" json:"billing,omitempty"`

	Notes       string `gorm:"type:text" json:"notes,omitempty"`
	CreatedByID uint   `gorm:"index" json:"created_by_id"`
	CreatedBy   *User  `gorm:"foreignKey:CreatedByID" json:"created_by,omitempty"`

	Items []PharmacySaleItem `gorm:"foreignKey:PharmacySaleID" json:"items,omitempty"`
}

func (PharmacySale) TableName() string {
	return "pharmacy_sales"
}

// PharmacySaleItem merepresentasikan item obat pada Penjualan apotek
type PharmacySaleItem struct {
	ID        uint           `gorm:"primarykey" json:"id"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`

	PharmacySaleID uint          `gorm:"not null;index" json:"pharmacy_sale_id"`
	PharmacySale   *PharmacySale `gorm:"foreignKey:PharmacySaleID" json:"-"`

	MedicineID   uint      `gorm:"not null;index" json:"medicine_id"`
	Medicine     *Medicine `gorm:"foreignKey:MedicineID" json:"medicine,omitempty"`
	MedicineName string    `gorm:"size:200;not null" json:"medicine_name"`
	MedicineCode string    `gorm:"size:50" json:"medicine_code,omitempty"`
	Unit         string    `gorm:"size:50" json:"unit"`

	ItemType     string `gorm:"size:20;default:'non_racikan'" json:"item_type,omitempty"`
	RacikanGroup string `gorm:"size:64;index" json:"racikan_group,omitempty"`
	RacikanName  string `gorm:"size:200" json:"racikan_name,omitempty"`
	RacikanType  string `gorm:"size:100" json:"racikan_type,omitempty"`
	RacikanQty   int    `gorm:"default:0" json:"racikan_qty,omitempty"`
	RacikanUnit  string `gorm:"size:50" json:"racikan_unit,omitempty"`
	Dosage       string `gorm:"size:100" json:"dosage,omitempty"`

	Quantity  int     `gorm:"not null;default:1" json:"quantity"`
	UnitPrice float64 `gorm:"type:decimal(15,2);default:0" json:"unit_price"`
	Subtotal  float64 `gorm:"type:decimal(15,2);default:0" json:"subtotal"`
	Signa     string  `gorm:"size:255" json:"signa,omitempty"`
	Signa2    string  `gorm:"size:255" json:"signa2,omitempty"`
	Notes     string  `gorm:"type:text" json:"notes,omitempty"`
}

func (PharmacySaleItem) TableName() string {
	return "pharmacy_sale_items"
}
