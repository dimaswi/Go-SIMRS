package printpdf

import (
	"bytes"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"starter/backend/database"
	"starter/backend/models"

	"github.com/gin-gonic/gin"
	"github.com/jung-kurt/gofpdf"
	"gorm.io/gorm"
)

// PrintProcedureOrderResult prints the result of a consultation or surgery procedure order.
func PrintProcedureOrderResult(c *gin.Context) {
	id := c.Param("id")

	var order models.ProcedureOrder
	if err := database.DB.
		Joins("SourceVisit").
		Joins("TargetVisit").
		Joins("SourceRoom").
		Joins("TargetRoom").
		Joins("Registration").
		Joins("OrderedBy").
		Joins("SurgeonDoctor").
		Joins("PerformedBy").
		Joins("ValidatedBy").
		Preload("SourceVisit.Registration.Patient").
		Preload("TargetVisit.RoomQueue").
		Preload("Registration.Patient").
		Preload("Consultation.Consultant").
		Preload("Items.Procedure.Parameters", func(db *gorm.DB) *gorm.DB {
			return db.Where("is_active = ?", true).Order("sort_order ASC")
		}).
		Preload("Items.Results.ProcedureParameter").
		First(&order, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Procedure order not found"})
		return
	}

	if order.OrderType != models.ProcedureOrderTypeSurgery && order.OrderType != models.ProcedureOrderTypeConsultation {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Order type tidak didukung untuk cetak hasil prosedur"})
		return
	}

	var patient *models.Patient
	if order.Registration != nil && order.Registration.Patient != nil {
		patient = order.Registration.Patient
	}
	if patient == nil && order.SourceVisit != nil && order.SourceVisit.Registration != nil {
		patient = order.SourceVisit.Registration.Patient
	}
	if patient == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Patient data not found"})
		return
	}

	hospitalInfo := getHospitalInfo()

	pdf := gofpdf.New("P", "mm", "A4", "")
	pdf.SetMargins(marginLeft, 10, marginRight)
	pdf.SetAutoPageBreak(false, 15)
	pdf.AddPage()

	title := "HASIL KONSULTASI"
	if order.OrderType == models.ProcedureOrderTypeSurgery {
		title = "CATATAN OPERASI"
	}
	orderNo := sanitizePrintedOrderNumber(order.OrderNumber)
	addHeader(pdf, hospitalInfo, title, orderNo)

	// Identitas pasien dan order
	addTableHeader(pdf, "INFORMASI PASIEN")
	addTableRow(pdf, "No. RM", safeString(patient.NoRM), 40)
	addTableRow(pdf, "Nama Pasien", safeString(patient.NamaLengkap), 40)
	birthDate := "-"
	if patient.TanggalLahir != nil && !patient.TanggalLahir.IsZero() {
		birthDate = formatDateIndonesian(patient.TanggalLahir.Time)
	}
	addTableRow(pdf, "Tanggal Lahir", birthDate, 40)
	if order.SourceVisit != nil {
		addTableRow(pdf, "No. Kunjungan", safeString(order.SourceVisit.VisitNumber), 40)
	}
	addTableRow(pdf, "No. Order", safeString(orderNo), 40)
	addTableRow(pdf, "Tanggal Order", formatDateTimeIndonesian(order.CreatedAt), 40)
	if order.CompletedAt != nil {
		addTableRow(pdf, "Tanggal Selesai", formatDateTimeIndonesian(*order.CompletedAt), 40)
	}
	addTableEnd(pdf)

	if order.OrderType == models.ProcedureOrderTypeConsultation {
		hasNarrativeResults := false
		if order.Consultation != nil {
			hasNarrativeResults = strings.TrimSpace(order.Consultation.Subjective) != "" ||
				strings.TrimSpace(order.Consultation.Objective) != "" ||
				strings.TrimSpace(order.Consultation.Assessment) != "" ||
				strings.TrimSpace(order.Consultation.Plan) != "" ||
				strings.TrimSpace(order.Consultation.Recommendation) != "" ||
				strings.TrimSpace(order.Consultation.Notes) != ""
		} else {
			hasNarrativeResults = strings.TrimSpace(order.ResultSummary) != "" ||
				strings.TrimSpace(order.Conclusion) != "" ||
				strings.TrimSpace(order.Suggestion) != ""
		}

		if hasNarrativeResults {
			addTableHeader(pdf, "HASIL KONSULTASI")
		}
		if order.Consultation != nil {
			if order.Consultation.Consultant != nil {
				addTableMultiRow(pdf, "Dokter Konsultan", order.Consultation.Consultant.NamaLengkap, 40)
			}
			if order.Consultation.Subjective != "" {
				addTableMultiRow(pdf, "Subjective (S)", order.Consultation.Subjective, 40)
			}
			if order.Consultation.Objective != "" {
				addTableMultiRow(pdf, "Objective (O)", order.Consultation.Objective, 40)
			}
			if order.Consultation.Assessment != "" {
				addTableMultiRow(pdf, "Assessment (A)", order.Consultation.Assessment, 40)
			}
			if order.Consultation.Plan != "" {
				addTableMultiRow(pdf, "Plan (P)", order.Consultation.Plan, 40)
			}
			if order.Consultation.Recommendation != "" {
				addTableMultiRow(pdf, "Rekomendasi", order.Consultation.Recommendation, 40)
			}
			if order.Consultation.Notes != "" {
				addTableMultiRow(pdf, "Catatan", order.Consultation.Notes, 40)
			}
		} else {
			if order.ResultSummary != "" {
				addTableMultiRow(pdf, "Ringkasan", order.ResultSummary, 40)
			}
			if order.Conclusion != "" {
				addTableMultiRow(pdf, "Kesimpulan", order.Conclusion, 40)
			}
			if order.Suggestion != "" {
				addTableMultiRow(pdf, "Saran", order.Suggestion, 40)
			}
		}
		if hasNarrativeResults {
			addTableEnd(pdf)
		}

		hasParameterResults := false
		for _, item := range order.Items {
			if item.Status == "cancelled" {
				continue
			}

			resultByParamID := map[uint]models.ProcedureOrderResult{}
			for _, result := range item.Results {
				resultByParamID[result.ProcedureParameterID] = result
			}

			procedureName := ""
			if item.Procedure != nil {
				procedureName = item.Procedure.Name
			}

			itemRows := 0
			for _, param := range item.Procedure.Parameters {
				res, ok := resultByParamID[param.ID]
				if !ok {
					continue
				}

				value := strings.TrimSpace(res.Value)
				if value == "" {
					if param.InputType == models.InputTypeNumber || res.NumericValue != 0 {
						value = strconv.FormatFloat(res.NumericValue, 'f', -1, 64)
					}
				}
				if value == "" {
					continue
				}

				if param.Unit != "" {
					value = fmt.Sprintf("%s %s", value, param.Unit)
				}

				if !hasParameterResults {
					addTableHeader(pdf, "HASIL PARAMETER KONSULTASI")
					hasParameterResults = true
				}

				if itemRows == 0 && procedureName != "" {
					addTableMultiRow(pdf, "Tindakan", procedureName, 40)
				}

				addTableMultiRow(pdf, param.Name, value, 40)
				if strings.TrimSpace(res.Notes) != "" {
					addTableMultiRow(pdf, param.Name+" (Catatan)", strings.TrimSpace(res.Notes), 40)
				}

				itemRows++
			}
		}
		if hasParameterResults {
			addTableEnd(pdf)
		}
	} else {
		addTableHeader(pdf, "LAPORAN OPERASI")
		if order.SurgeonDoctor != nil {
			addTableMultiRow(pdf, "Dokter Operator", order.SurgeonDoctor.NamaLengkap, 40)
		}
		if order.ScheduledDate != nil {
			addTableMultiRow(pdf, "Jadwal Operasi", formatDateTimeIndonesian(*order.ScheduledDate), 40)
		}
		if order.ResultSummary != "" {
			addTableMultiRow(pdf, "Deskripsi", order.ResultSummary, 40)
		}
		if order.Conclusion != "" {
			addTableMultiRow(pdf, "Kesimpulan", order.Conclusion, 40)
		}
		if order.Suggestion != "" {
			addTableMultiRow(pdf, "Saran", order.Suggestion, 40)
		}
		for idx, item := range order.Items {
			name := ""
			if item.Procedure != nil {
				name = item.Procedure.Name
			}
			if name == "" {
				continue
			}
			addTableMultiRow(pdf, fmt.Sprintf("Tindakan %d", idx+1), name, 40)
			if item.Notes != "" {
				addTableMultiRow(pdf, "Catatan", item.Notes, 40)
			}
		}
		addTableEnd(pdf)
	}

	if clinicalNotes := sanitizePrintedNotes(order.ClinicalNotes); clinicalNotes != "" {
		addTableHeader(pdf, "CATATAN KLINIS")
		addTableFullRow(pdf, clinicalNotes, false)
		addTableEnd(pdf)
	}

	docType := models.DocTypeOperativeReport
	doctorName := "-"
	if order.SurgeonDoctor != nil {
		doctorName = resolveAssignedUserNameFromEmployee(order.SurgeonDoctor, doctorName)
	}
	if order.OrderType == models.ProcedureOrderTypeConsultation {
		docType = models.DocTypeConsultationResult
		if order.Consultation != nil && order.Consultation.Consultant != nil {
			doctorName = resolveAssignedUserNameFromEmployee(order.Consultation.Consultant, doctorName)
		}
		if doctorName == "-" && order.TargetVisit != nil && order.TargetVisit.Doctor != nil {
			doctorName = resolveAssignedUserNameFromEmployee(order.TargetVisit.Doctor, doctorName)
		}
	}
	if doctorName == "-" && order.ValidatedBy != nil {
		doctorName = resolveAssignedUserNameFromEmployee(order.ValidatedBy, doctorName)
	}
	if doctorName == "-" && order.PerformedBy != nil {
		doctorName = resolveAssignedUserNameFromEmployee(order.PerformedBy, doctorName)
	}
	if doctorName == "-" && order.OrderedBy != nil {
		doctorName = resolveAssignedUserNameFromEmployee(order.OrderedBy, doctorName)
	}
	if order.OrderType == models.ProcedureOrderTypeConsultation {
		addDualSignature(pdf, hospitalInfo.City, doctorName, docType, order.ID,
			sigLookupFromQuery(c),
			signatureLookup{DocType: models.DocTypeOperativeReport, DocID: order.ID})
	} else {
		addDualSignature(pdf, hospitalInfo.City, doctorName, docType, order.ID, sigLookupFromQuery(c))
	}

	var buf bytes.Buffer
	if err := pdf.Output(&buf); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to generate PDF"})
		return
	}

	filePrefix := "Hasil_Konsultasi"
	if order.OrderType == models.ProcedureOrderTypeSurgery {
		filePrefix = "Laporan_Operasi"
	}
	filename := fmt.Sprintf("%s_%s.pdf", filePrefix, orderNo)
	c.Header("Content-Type", "application/pdf")
	c.Header("Content-Disposition", fmt.Sprintf("inline; filename=\"%s\"", filename))
	c.Data(http.StatusOK, "application/pdf", buf.Bytes())
}
