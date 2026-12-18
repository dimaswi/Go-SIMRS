package master

import (
	masterHandlers "starter/backend/handlers/master"

	"github.com/gin-gonic/gin"
)

func SetupNutritionRoutes(rg *gin.RouterGroup) {
	nutrition := rg.Group("/nutrition")
	{
		// Reference data (categories, diet types, meal times)
		nutrition.GET("/categories", masterHandlers.GetNutritionMenuCategories)
		nutrition.GET("/diet-types", masterHandlers.GetNutritionDietTypes)
		nutrition.POST("/diet-types", masterHandlers.CreateNutritionDietType)
		nutrition.GET("/meal-times", masterHandlers.GetNutritionMealTimes)
		nutrition.GET("/ingredient-units", masterHandlers.GetNutritionIngredientUnits)

		// Master Menu Makanan
		menus := nutrition.Group("/menus")
		{
			menus.GET("", masterHandlers.GetNutritionMenus)
			menus.GET("/:id", masterHandlers.GetNutritionMenu)
			menus.POST("", masterHandlers.CreateNutritionMenu)
			menus.PUT("/:id", masterHandlers.UpdateNutritionMenu)
			menus.DELETE("/:id", masterHandlers.DeleteNutritionMenu)
		}

		// Master Bahan Gizi
		ingredients := nutrition.Group("/ingredients")
		{
			ingredients.GET("", masterHandlers.GetNutritionIngredients)
			ingredients.GET("/:id", masterHandlers.GetNutritionIngredient)
			ingredients.POST("", masterHandlers.CreateNutritionIngredient)
			ingredients.PUT("/:id", masterHandlers.UpdateNutritionIngredient)
			ingredients.DELETE("/:id", masterHandlers.DeleteNutritionIngredient)
		}

		// Input Faktur Bahan Gizi (tanpa stok)
		invoices := nutrition.Group("/invoices")
		{
			invoices.GET("", masterHandlers.GetNutritionIngredientInvoices)
			invoices.GET("/:id", masterHandlers.GetNutritionIngredientInvoice)
			invoices.POST("", masterHandlers.CreateNutritionIngredientInvoice)
			invoices.PUT("/:id", masterHandlers.UpdateNutritionIngredientInvoice)
			invoices.DELETE("/:id", masterHandlers.DeleteNutritionIngredientInvoice)
		}

		// Master Paket Makanan
		mealPackages := nutrition.Group("/meal-packages")
		{
			mealPackages.GET("", masterHandlers.GetNutritionPackages)
			mealPackages.GET("/:id", masterHandlers.GetNutritionPackage)
			mealPackages.POST("", masterHandlers.CreateNutritionPackage)
			mealPackages.PUT("/:id", masterHandlers.UpdateNutritionPackage)
			mealPackages.DELETE("/:id", masterHandlers.DeleteNutritionPackage)
		}

		// Order Gizi (Nutrition Orders)
		orders := nutrition.Group("/orders")
		{
			orders.GET("", masterHandlers.GetNutritionOrders)
			orders.GET("/:id", masterHandlers.GetNutritionOrder)
			orders.POST("", masterHandlers.CreateNutritionOrder)
			orders.PUT("/:id/status", masterHandlers.UpdateNutritionOrderStatus)
			orders.DELETE("/:id", masterHandlers.DeleteNutritionOrder)
		}

		// Kitchen Dashboard
		nutrition.GET("/kitchen", masterHandlers.GetKitchenDashboard)

		// Nutrition Reports
		nutrition.GET("/reports/ingredient-usage", masterHandlers.GetNutritionIngredientUsageReport)
	}
}
