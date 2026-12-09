using StokYonetim.Domain.Common;
using StokYonetim.Domain.Inventory;

namespace StokYonetim.Domain.Tests;

public class StockBalanceTests
{
    private static StockBalance NewBalance() => StockBalance.Create(Guid.NewGuid(), Guid.NewGuid());

    [Fact]
    public void Increase_calculates_weighted_average_cost()
    {
        var balance = NewBalance();

        balance.Increase(10, 100m, TestData.Now);
        balance.Increase(10, 200m, TestData.Now);

        balance.Quantity.Should().Be(20);
        balance.AverageCost.Should().Be(150m);
        balance.TotalValue.Should().Be(3000m);
    }

    [Fact]
    public void Decrease_keeps_average_cost_and_returns_it()
    {
        var balance = NewBalance();
        balance.Increase(10, 50m, TestData.Now);

        var cost = balance.Decrease(4, TestData.Now);

        cost.Should().Be(50m);
        balance.Quantity.Should().Be(6);
        balance.AverageCost.Should().Be(50m);
    }

    [Fact]
    public void Decrease_more_than_available_throws_and_never_goes_negative()
    {
        var balance = NewBalance();
        balance.Increase(5, 10m, TestData.Now);

        var act = () => balance.Decrease(6, TestData.Now);

        act.Should().Throw<DomainException>().Which.Code.Should().Be(InventoryErrors.InsufficientStock);
        balance.Quantity.Should().Be(5);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void Non_positive_quantities_are_rejected(decimal quantity)
    {
        var balance = NewBalance();
        balance.Invoking(b => b.Increase(quantity, 1m, TestData.Now)).Should().Throw<DomainException>();
        balance.Invoking(b => b.Decrease(quantity, TestData.Now)).Should().Throw<DomainException>();
    }

    [Fact]
    public void Negative_unit_cost_is_rejected()
    {
        NewBalance().Invoking(b => b.Increase(1, -1m, TestData.Now)).Should().Throw<DomainException>();
    }

    [Fact]
    public void ReverseIncrease_restores_previous_average_cost()
    {
        var balance = NewBalance();
        balance.Increase(10, 100m, TestData.Now);
        balance.Increase(10, 200m, TestData.Now);

        balance.ReverseIncrease(10, 200m, TestData.Now);

        balance.Quantity.Should().Be(10);
        balance.AverageCost.Should().Be(100m);
    }

    [Fact]
    public void Every_change_increments_version()
    {
        var balance = NewBalance();
        balance.Increase(10, 1m, TestData.Now);
        balance.Decrease(1, TestData.Now);

        balance.Version.Should().Be(2);
        balance.LastMovementAtUtc.Should().Be(TestData.Now);
    }

    [Fact]
    public void Low_stock_event_is_raised_only_when_threshold_is_crossed()
    {
        var balance = NewBalance();
        balance.Increase(10, 1m, TestData.Now);

        balance.Decrease(4, TestData.Now, minimumStockLevel: 5); // 10 -> 6: eşik geçilmedi
        balance.DomainEvents.Should().BeEmpty();

        balance.Decrease(2, TestData.Now, minimumStockLevel: 5); // 6 -> 4: eşik geçildi
        balance.DomainEvents.Should().ContainSingle().Which.Should().BeOfType<LowStockLevelReachedEvent>();

        balance.Decrease(1, TestData.Now, minimumStockLevel: 5); // 4 -> 3: zaten altında, tekrar uyarı yok
        balance.DomainEvents.Should().HaveCount(1);
    }

    [Theory]
    [InlineData(0, 5, true)]   // takip yokken 5'e çekildi, stok 3 => uyarı
    [InlineData(2, 5, true)]   // 2'den 5'e: stok 3 artık kritik => uyarı
    [InlineData(4, 5, false)]  // zaten kritikti => tekrar uyarı yok
    [InlineData(5, 2, false)]  // seviye düşürüldü => uyarı yok
    public void Raising_minimum_level_above_quantity_raises_alert(decimal previous, decimal next, bool expected)
    {
        var balance = NewBalance();
        balance.Increase(3, 1m, TestData.Now);

        balance.ReevaluateMinimumLevel(previous, next);

        balance.DomainEvents.OfType<LowStockLevelReachedEvent>().Any().Should().Be(expected);
    }
}
